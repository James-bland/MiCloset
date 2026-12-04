import type { SyncedCalendarEvent } from '../utils/icsParser';

export interface GoogleCalendarSummary {
  id: string;
  summary: string;
  backgroundColor: string;
  primary: boolean;
}

export interface GoogleTokenSession {
  accessToken: string;
  expiresAt: number;
}

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const TOKEN_STORAGE_KEY = 'micloset-google-cal-token-v1';

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => {
    requestAccessToken: (options?: { prompt?: string }) => void;
  };
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

let gisLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Entorno sin navegador.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () =>
        reject(new Error('No se pudo cargar Google Identity Services.'))
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('No se pudo cargar Google Identity Services.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export function loadStoredGoogleToken(): GoogleTokenSession | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GoogleTokenSession;
    if (!parsed.accessToken || parsed.expiresAt <= Date.now() + 30_000) {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredGoogleToken(session: GoogleTokenSession): void {
  try {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignorar
  }
}

export function clearStoredGoogleToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignorar
  }
}

/**
 * Abre la ventana oficial de inicio de sesión de Google (Gmail) con permiso
 * de solo lectura para listar todos los calendarios del usuario.
 */
export async function connectGoogleCalendar(
  clientId: string,
  interactive = true
): Promise<GoogleTokenSession> {
  const cleanedClientId = clientId.trim();
  if (!cleanedClientId) {
    throw new Error('Configura primero tu Google OAuth Client ID.');
  }

  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services no está disponible.');
  }

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: cleanedClientId,
      scope: CALENDAR_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description ||
                'No se completó el inicio de sesión con Google.'
            )
          );
          return;
        }
        const expiresInSec = Number(response.expires_in ?? 3500);
        const session: GoogleTokenSession = {
          accessToken: response.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
        };
        saveStoredGoogleToken(session);
        resolve(session);
      },
      error_callback: () => {
        reject(new Error('Se cerró o bloqueó la ventana emergente de Google.'));
      },
    });

    client.requestAccessToken({
      prompt: interactive ? 'select_account' : '',
    });
  });
}

export async function fetchGoogleCalendarList(
  accessToken: string
): Promise<GoogleCalendarSummary[]> {
  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (res.status === 401) {
    clearStoredGoogleToken();
    throw new Error('Tu sesión de Google expiró. Vuelve a conectar tu Gmail.');
  }

  if (!res.ok) {
    throw new Error('No se pudo obtener la lista de calendarios de Gmail.');
  }

  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      summaryOverride?: string;
      backgroundColor?: string;
      primary?: boolean;
    }>;
  };

  return (data.items ?? []).map((item) => ({
    id: item.id,
    summary: item.summaryOverride || item.summary || 'Calendario',
    backgroundColor: item.backgroundColor || '#0071E3',
    primary: Boolean(item.primary),
  }));
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalTime(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export async function fetchGoogleCalendarsEvents(
  accessToken: string,
  calendars: GoogleCalendarSummary[]
): Promise<SyncedCalendarEvent[]> {
  if (calendars.length === 0) return [];

  const now = new Date();
  const timeMin = new Date(
    now.getFullYear(),
    now.getMonth() - 1,
    1
  ).toISOString();
  const timeMax = new Date(
    now.getFullYear(),
    now.getMonth() + 4,
    0
  ).toISOString();

  const results = await Promise.all(
    calendars.map(async (cal) => {
      const url =
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
          cal.id
        )}/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(
          timeMin
        )}&timeMax=${encodeURIComponent(timeMax)}`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (res.status === 401) {
        clearStoredGoogleToken();
        throw new Error('Tu sesión de Google expiró. Vuelve a conectar tu Gmail.');
      }

      if (!res.ok) return [] as SyncedCalendarEvent[];

      const data = (await res.json()) as {
        items?: Array<{
          id: string;
          status?: string;
          summary?: string;
          location?: string;
          start?: { date?: string; dateTime?: string };
        }>;
      };

      const mapped: SyncedCalendarEvent[] = [];
      for (const item of data.items ?? []) {
        if (item.status === 'cancelled') continue;
        const startDate = item.start?.date;
        const startDateTime = item.start?.dateTime;

        let dateKey = '';
        let timeStr = '';

        if (startDate) {
          dateKey = startDate.slice(0, 10);
          timeStr = '';
        } else if (startDateTime) {
          const parsed = new Date(startDateTime);
          if (Number.isNaN(parsed.getTime())) continue;
          dateKey = toLocalDateKey(parsed);
          timeStr = toLocalTime(parsed);
        } else {
          continue;
        }

        mapped.push({
          id: `gcal-${cal.id}-${item.id}`,
          date: dateKey,
          time: timeStr,
          title: item.summary || '(Sin título)',
          location: item.location,
          source: 'google',
          calendarName: cal.summary,
          colorHex: cal.backgroundColor,
        });
      }

      return mapped;
    })
  );

  return results.flat();
}
