/**
 * Parser ligero RFC 5545 (.ics / webcal://) para vincular Apple Calendar (iCloud)
 * directamente en el Panel iPad sin necesidad de backend.
 *
 * Soporta:
 * - Desplegado de líneas largas (folded lines)
 * - Fechas de todo el día (VALUE=DATE) y fechas con hora UTC o TZID local
 * - Eventos recurrentes básicos (RRULE: FREQ=DAILY | WEEKLY | MONTHLY | YEARLY)
 */

export interface SyncedCalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD (hora local)
  time: string; // HH:mm o '' para todo el día
  title: string;
  location?: string;
  source: 'google' | 'ical';
  calendarName: string;
  colorHex: string;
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

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDate(
  rawValue: string,
  params: string
): { date: Date; allDay: boolean } | null {
  const value = rawValue.trim();

  // Todo el día: YYYYMMDD
  if (params.includes('VALUE=DATE') || /^\d{8}$/.test(value)) {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(value);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0);
    return { date: d, allDay: true };
  }

  // Fecha + hora: YYYYMMDDTHHMMSS(Z?)
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(value);
  if (!m) return null;

  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6] ?? '0');
  const isUtc = Boolean(m[7]);

  const date = isUtc
    ? new Date(Date.UTC(year, month, day, hour, minute, second))
    : new Date(year, month, day, hour, minute, second);

  return { date, allDay: false };
}

function parseRrule(rrule: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const part of rrule.split(';')) {
    const [k, v] = part.split('=');
    if (k && v) map[k.trim().toUpperCase()] = v.trim().toUpperCase();
  }
  return map;
}

function expandRecurringEvent(
  baseDate: Date,
  allDay: boolean,
  rruleRaw: string,
  windowStart: Date,
  windowEnd: Date
): Date[] {
  const rule = parseRrule(rruleRaw);
  const freq = rule.FREQ;
  const interval = Math.max(1, Number(rule.INTERVAL ?? '1') || 1);
  const maxCount = rule.COUNT ? Math.min(200, Number(rule.COUNT) || 1) : 120;

  let untilDate: Date | null = null;
  if (rule.UNTIL) {
    const parsedUntil = parseIcsDate(rule.UNTIL, '');
    if (parsedUntil) untilDate = parsedUntil.date;
  }

  const effectiveEnd =
    untilDate && untilDate.getTime() < windowEnd.getTime()
      ? untilDate
      : windowEnd;

  const occurrences: Date[] = [];
  const cursor = new Date(baseDate.getTime());

  for (let i = 0; i < maxCount; i += 1) {
    if (cursor.getTime() > effectiveEnd.getTime()) break;
    if (cursor.getTime() >= windowStart.getTime()) {
      occurrences.push(new Date(cursor.getTime()));
    }

    if (freq === 'DAILY') {
      cursor.setDate(cursor.getDate() + interval);
    } else if (freq === 'WEEKLY') {
      cursor.setDate(cursor.getDate() + 7 * interval);
    } else if (freq === 'MONTHLY') {
      cursor.setMonth(cursor.getMonth() + interval);
    } else if (freq === 'YEARLY') {
      cursor.setFullYear(cursor.getFullYear() + interval);
    } else {
      break;
    }

    // Evitar bucles infinitos en fechas inválidas
    if (Number.isNaN(cursor.getTime())) break;
  }

  // Si es evento sin ocurrencia en la ventana pero inicia dentro, asegurar baseDate
  if (
    occurrences.length === 0 &&
    !allDay &&
    baseDate >= windowStart &&
    baseDate <= windowEnd
  ) {
    occurrences.push(baseDate);
  }

  return occurrences;
}

/**
 * Parsea texto crudo de un archivo .ics y devuelve eventos dentro de la ventana
 * [-60 días, +180 días] alrededor de hoy.
 */
export function parseIcsCalendarText(
  icsText: string,
  nowDate: Date = new Date(),
  meta: { calendarName?: string; colorHex?: string } = {}
): SyncedCalendarEvent[] {
  const calendarName = meta.calendarName?.trim() || 'Calendario';
  const colorHex = meta.colorHex || '#0071E3';
  // Desplegar líneas continuadas (RFC 5545: CRLF + espacio o tab)
  const unfolded = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const windowStart = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth() - 2,
    1
  );
  const windowEnd = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth() + 6,
    31
  );

  const events: SyncedCalendarEvent[] = [];
  let inEvent = false;
  let uid = '';
  let summary = '';
  let location = '';
  let dtStartRaw = '';
  let dtStartParams = '';
  let rrule = '';

  const flushEvent = () => {
    if (!summary || !dtStartRaw) return;
    const parsedStart = parseIcsDate(dtStartRaw, dtStartParams);
    if (!parsedStart) return;

    const dates = rrule
      ? expandRecurringEvent(
          parsedStart.date,
          parsedStart.allDay,
          rrule,
          windowStart,
          windowEnd
        )
      : parsedStart.date >= windowStart && parsedStart.date <= windowEnd
        ? [parsedStart.date]
        : [];

    dates.forEach((dt, idx) => {
      events.push({
        id: `ics-${calendarName}-${uid || summary}-${toLocalDateKey(dt)}-${idx}`,
        date: toLocalDateKey(dt),
        time: parsedStart.allDay ? '' : toLocalTime(dt),
        title: unescapeIcsText(summary),
        location: location ? unescapeIcsText(location) : undefined,
        source: 'ical',
        calendarName,
        colorHex,
      });
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      uid = '';
      summary = '';
      location = '';
      dtStartRaw = '';
      dtStartParams = '';
      rrule = '';
      continue;
    }

    if (line === 'END:VEVENT') {
      flushEvent();
      inEvent = false;
      continue;
    }

    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const left = line.slice(0, colonIdx);
    const val = line.slice(colonIdx + 1);
    const semiIdx = left.indexOf(';');
    const propName = (semiIdx === -1 ? left : left.slice(0, semiIdx)).toUpperCase();
    const propParams = semiIdx === -1 ? '' : left.slice(semiIdx + 1).toUpperCase();

    if (propName === 'UID') uid = val;
    else if (propName === 'SUMMARY') summary = val;
    else if (propName === 'LOCATION') location = val;
    else if (propName === 'DTSTART') {
      dtStartRaw = val;
      dtStartParams = propParams;
    } else if (propName === 'RRULE') {
      rrule = val;
    }
  }

  return events;
}

/**
 * Normaliza enlaces webcal:// de Apple iCloud a https://.
 */
export function normalizeCalendarFeedUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (/^webcal:\/\//i.test(trimmed)) {
    return trimmed.replace(/^webcal:\/\//i, 'https://');
  }
  return trimmed;
}

/**
 * Descarga un calendario .ics de Google Calendar (Dirección secreta iCal) o Apple iCloud
 * con respaldo CORS automático para navegadores.
 */
export async function fetchCalendarFeedEvents(
  rawUrl: string,
  meta: { calendarName: string; colorHex: string }
): Promise<SyncedCalendarEvent[]> {
  const httpsUrl = normalizeCalendarFeedUrl(rawUrl);
  if (!httpsUrl) return [];

  const attempts = [
    httpsUrl,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(httpsUrl)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(httpsUrl)}`,
  ];

  let lastError = `No se pudo leer "${meta.calendarName}".`;

  for (const endpoint of attempts) {
    try {
      const res = await fetch(endpoint);
      if (!res.ok) {
        lastError = `Error HTTP ${res.status} al leer "${meta.calendarName}".`;
        continue;
      }
      const text = await res.text();
      if (text.includes('BEGIN:VCALENDAR')) {
        return parseIcsCalendarText(text, new Date(), meta);
      }
      lastError = `"${meta.calendarName}" no devolvió un archivo .ics válido.`;
    } catch {
      lastError = `Error de red al consultar "${meta.calendarName}".`;
    }
  }

  throw new Error(lastError);
}
