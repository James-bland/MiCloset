import { getSupabaseClient } from '../lib/supabase';
import type { WeatherCondition } from '../types/domain';
import { isMissingHubTableError } from './missionService';

export interface LiveWeatherData {
  temperature: number;
  apparentTemperature: number;
  tempMin: number | null;
  tempMax: number | null;
  weatherCode: number;
  conditionLabel: string;
  closetCondition: WeatherCondition;
  locationName: string;
  updatedAt: string;
}

export interface ShortcutTileConfig {
  id: string;
  label: string;
  subtitle: string;
  shortcutName: string;
  group: 'lights' | 'speaker';
  accent: 'amber' | 'slate' | 'blue' | 'purple' | 'green' | 'rose';
}

export interface RoomTask {
  id: string;
  text: string;
  done: boolean;
}

export interface RoomCalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm o ''
  title: string;
  color: 'blue' | 'rose' | 'green' | 'amber' | 'purple';
}

export type HubWidgetId =
  | 'calendar'
  | 'lights'
  | 'closet'
  | 'music'
  | 'camera'
  | 'tasks';

export interface HubWidgetLayoutItem {
  id: HubWidgetId;
  colSpan: 1 | 2 | 3;
  tall: boolean;
}

export interface CalendarFeedConfig {
  id: string;
  name: string;
  url: string;
  colorHex: string;
  enabled: boolean;
}

export const CALENDAR_FEED_COLORS = [
  '#0071E3',
  '#34C759',
  '#FF2D55',
  '#FF9500',
  '#AF52DE',
  '#0EA5E9',
] as const;

export interface RoomHubConfig {
  defaultToHubOnThisDevice: boolean;
  roomTitle: string;
  cityName: string;
  latitude: number | null;
  longitude: number | null;
  cameraName: string;
  cameraUrl: string;
  cameraMode: 'image' | 'iframe';
  appleMusicUrl: string;
  googleClientId: string;
  selectedGoogleCalendarIds: string[];
  calendarFeeds: CalendarFeedConfig[];
  idleTimeoutMinutes: number; // 0 = desactivado, 1, 2, 5, 10
  widgetLayout: HubWidgetLayoutItem[];
  shortcuts: ShortcutTileConfig[];
}

export const DEFAULT_WIDGET_LAYOUT: HubWidgetLayoutItem[] = [
  { id: 'tasks', colSpan: 2, tall: false },
  { id: 'lights', colSpan: 1, tall: false },
  { id: 'calendar', colSpan: 2, tall: false },
  { id: 'music', colSpan: 1, tall: false },
  { id: 'closet', colSpan: 2, tall: false },
  { id: 'camera', colSpan: 1, tall: false },
];

const CONFIG_KEY = 'micloset-room-hub-config-v1';
const TASKS_KEY = 'micloset-room-hub-tasks-v1';
const EVENTS_KEY = 'micloset-room-hub-events-v1';

export const DEFAULT_HUB_CONFIG: RoomHubConfig = {
  defaultToHubOnThisDevice: false,
  roomTitle: 'Mi Cuarto',
  cityName: 'Automático',
  latitude: null,
  longitude: null,
  cameraName: 'Cámara del cuarto',
  cameraUrl: '',
  cameraMode: 'image',
  appleMusicUrl: '',
  googleClientId: (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim(),
  selectedGoogleCalendarIds: [],
  calendarFeeds: [],
  idleTimeoutMinutes: 2,
  widgetLayout: DEFAULT_WIDGET_LAYOUT,
  shortcuts: [
    {
      id: 'light-on',
      label: 'Encender luces',
      subtitle: 'CozyLife · Luz principal',
      shortcutName: 'Encender luces',
      group: 'lights',
      accent: 'amber',
    },
    {
      id: 'light-off',
      label: 'Apagar luces',
      subtitle: 'CozyLife · Apagado total',
      shortcutName: 'Apagar luces',
      group: 'lights',
      accent: 'slate',
    },
    {
      id: 'light-study',
      label: 'Modo Estudio',
      subtitle: 'CozyLife · Luz blanca 100%',
      shortcutName: 'Modo Estudio',
      group: 'lights',
      accent: 'blue',
    },
    {
      id: 'light-relax',
      label: 'Modo Relax',
      subtitle: 'CozyLife · Luz cálida tenue',
      shortcutName: 'Modo Relax',
      group: 'lights',
      accent: 'purple',
    },
    {
      id: 'music-play',
      label: 'Reproducir Music',
      subtitle: 'Apple Music · Reproducir',
      shortcutName: 'Reproducir Apple Music',
      group: 'speaker',
      accent: 'rose',
    },
    {
      id: 'music-pause',
      label: 'Pausar Music',
      subtitle: 'Apple Music · Pausa',
      shortcutName: 'Pausar Musica',
      group: 'speaker',
      accent: 'slate',
    },
    {
      id: 'music-airplay',
      label: 'Bocina / AirPlay',
      subtitle: 'Enviar audio a bocina',
      shortcutName: 'Conectar Bocina',
      group: 'speaker',
      accent: 'blue',
    },
  ],
};

function mergeWidgetLayout(
  saved?: HubWidgetLayoutItem[]
): HubWidgetLayoutItem[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return DEFAULT_WIDGET_LAYOUT;
  }
  const validIds = new Set<HubWidgetId>(DEFAULT_WIDGET_LAYOUT.map((w) => w.id));
  const seen = new Set<HubWidgetId>();
  const cleaned: HubWidgetLayoutItem[] = [];

  for (const item of saved) {
    if (item && validIds.has(item.id) && !seen.has(item.id)) {
      seen.add(item.id);
      const colSpan: 1 | 2 | 3 =
        item.colSpan === 1 || item.colSpan === 2 || item.colSpan === 3
          ? item.colSpan
          : 1;
      cleaned.push({ id: item.id, colSpan, tall: Boolean(item.tall) });
    }
  }

  for (const def of DEFAULT_WIDGET_LAYOUT) {
    if (!seen.has(def.id)) {
      cleaned.push(def);
    }
  }
  return cleaned;
}

export function normalizeRoomHubConfig(
  parsed: (Partial<RoomHubConfig> & { appleCalendarUrl?: string }) | null | undefined
): RoomHubConfig {
  if (!parsed || typeof parsed !== 'object') {
    return DEFAULT_HUB_CONFIG;
  }

  let calendarFeeds: CalendarFeedConfig[] = Array.isArray(parsed.calendarFeeds)
    ? parsed.calendarFeeds
    : [];

  // Migrar enlace previo de appleCalendarUrl si existía
  if (calendarFeeds.length === 0 && parsed.appleCalendarUrl?.trim()) {
    calendarFeeds = [
      {
        id: 'migrated-cal-1',
        name: 'Calendario iCloud',
        url: parsed.appleCalendarUrl.trim(),
        colorHex: '#FF2D55',
        enabled: true,
      },
    ];
  }

  return {
    ...DEFAULT_HUB_CONFIG,
    ...parsed,
    appleMusicUrl: parsed.appleMusicUrl ?? '',
    googleClientId:
      parsed.googleClientId ?? DEFAULT_HUB_CONFIG.googleClientId,
    selectedGoogleCalendarIds: Array.isArray(parsed.selectedGoogleCalendarIds)
      ? parsed.selectedGoogleCalendarIds
      : [],
    calendarFeeds,
    idleTimeoutMinutes:
      typeof parsed.idleTimeoutMinutes === 'number' &&
      parsed.idleTimeoutMinutes >= 0
        ? parsed.idleTimeoutMinutes
        : DEFAULT_HUB_CONFIG.idleTimeoutMinutes,
    widgetLayout: mergeWidgetLayout(parsed.widgetLayout),
    shortcuts:
      Array.isArray(parsed.shortcuts) && parsed.shortcuts.length > 0
        ? parsed.shortcuts
        : DEFAULT_HUB_CONFIG.shortcuts,
  };
}

export function loadRoomHubConfig(): RoomHubConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_HUB_CONFIG;
    const parsed = JSON.parse(raw) as Partial<RoomHubConfig> & {
      appleCalendarUrl?: string;
    };
    return normalizeRoomHubConfig(parsed);
  } catch {
    return DEFAULT_HUB_CONFIG;
  }
}

export function saveRoomHubConfig(config: RoomHubConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignorar si almacenamiento local no disponible
  }
}

export interface CloudHubSyncResult {
  config: RoomHubConfig;
  localEvents: RoomCalendarEvent[];
  synced: boolean;
  schemaMissing: boolean;
}

function hasCustomizedLocalConfig(config: RoomHubConfig): boolean {
  return (
    config.calendarFeeds.length > 0 ||
    Boolean(config.appleMusicUrl.trim()) ||
    Boolean(config.cameraUrl.trim()) ||
    Boolean(config.googleClientId.trim()) ||
    config.latitude !== null ||
    config.roomTitle !== DEFAULT_HUB_CONFIG.roomTitle
  );
}

/**
 * Carga la configuración de MiHub y eventos locales desde Supabase para que
 * computadora, iPhone y iPad compartan exactamente los mismos links y ajustes.
 */
export async function fetchCloudHubState(
  userId: string
): Promise<CloudHubSyncResult> {
  const localConfig = loadRoomHubConfig();
  const localEvents = loadRoomEvents();
  const supabase = getSupabaseClient();

  if (!supabase || !userId) {
    return {
      config: localConfig,
      localEvents,
      synced: false,
      schemaMissing: false,
    };
  }

  const { data, error } = await supabase
    .from('hub_settings')
    .select('config, local_events')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    return {
      config: localConfig,
      localEvents,
      synced: false,
      schemaMissing: isMissingHubTableError(error),
    };
  }

  if (data) {
    const mergedConfig = normalizeRoomHubConfig(
      data.config as Partial<RoomHubConfig>
    );
    const mergedEvents = Array.isArray(data.local_events)
      ? (data.local_events as RoomCalendarEvent[])
      : [];
    saveRoomHubConfig(mergedConfig);
    saveRoomEvents(mergedEvents);
    return {
      config: mergedConfig,
      localEvents: mergedEvents,
      synced: true,
      schemaMissing: false,
    };
  }

  // Primera vez en la nube: si este dispositivo ya tenía links guardados localmente, subirlos automáticamente
  if (hasCustomizedLocalConfig(localConfig) || localEvents.length > 0) {
    await supabase.from('hub_settings').upsert(
      {
        user_id: userId,
        config: localConfig,
        local_events: localEvents,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  }

  return {
    config: localConfig,
    localEvents,
    synced: true,
    schemaMissing: false,
  };
}

/**
 * Guarda la configuración de MiHub localmente y la sincroniza en Supabase.
 */
export async function saveCloudHubConfig(
  userId: string,
  config: RoomHubConfig
): Promise<{ synced: boolean; schemaMissing: boolean; error?: string }> {
  saveRoomHubConfig(config);
  const supabase = getSupabaseClient();
  if (!supabase || !userId) {
    return { synced: false, schemaMissing: false };
  }

  const { error } = await supabase.from('hub_settings').upsert(
    {
      user_id: userId,
      config,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    return {
      synced: false,
      schemaMissing: isMissingHubTableError(error),
      error: error.message,
    };
  }

  return { synced: true, schemaMissing: false };
}

/**
 * Guarda los eventos rápidos del calendario localmente y los sincroniza en Supabase.
 */
export async function saveCloudHubEvents(
  userId: string,
  events: RoomCalendarEvent[]
): Promise<{ synced: boolean; schemaMissing: boolean }> {
  saveRoomEvents(events);
  const supabase = getSupabaseClient();
  if (!supabase || !userId) {
    return { synced: false, schemaMissing: false };
  }

  const { error } = await supabase.from('hub_settings').upsert(
    {
      user_id: userId,
      local_events: events,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    return {
      synced: false,
      schemaMissing: isMissingHubTableError(error),
    };
  }

  return { synced: true, schemaMissing: false };
}

export function loadRoomTasks(): RoomTask[] {
  try {
    const raw = localStorage.getItem(TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RoomTask[]) : [];
  } catch {
    return [];
  }
}

export function saveRoomTasks(tasks: RoomTask[]): void {
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // Ignorar
  }
}

export function loadRoomEvents(): RoomCalendarEvent[] {
  try {
    const raw = localStorage.getItem(EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RoomCalendarEvent[]) : [];
  } catch {
    return [];
  }
}

export function saveRoomEvents(events: RoomCalendarEvent[]): void {
  try {
    localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
  } catch {
    // Ignorar
  }
}

/**
 * Construye la URL nativa de Apple Shortcuts (Atajos) para iPadOS/iOS.
 */
export function buildAppleShortcutUrl(shortcutName: string): string {
  return `shortcuts://run-shortcut?name=${encodeURIComponent(shortcutName.trim())}`;
}

/**
 * Convierte un enlace estándar de Apple Music (music.apple.com) a su reproductor
 * oficial incrustable (embed.music.apple.com).
 */
export function toAppleMusicEmbedUrl(rawUrl: string): string | null {
  const cleaned = rawUrl.trim();
  if (!cleaned) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.hostname === 'embed.music.apple.com') {
      return parsed.toString();
    }
    if (parsed.hostname === 'music.apple.com') {
      parsed.hostname = 'embed.music.apple.com';
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function mapWmoWeather(
  code: number,
  tempC: number
): {
  label: string;
  closetCondition: WeatherCondition;
} {
  if (
    [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(
      code
    )
  ) {
    return { label: 'Lluvioso', closetCondition: 'lluvioso' };
  }
  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return { label: 'Muy frío', closetCondition: 'frio' };
  }

  let label = 'Despejado';
  if ([1, 2].includes(code)) label = 'Parcialmente nublado';
  else if (code === 3) label = 'Nublado';
  else if ([45, 48].includes(code)) label = 'Neblina';

  if (tempC >= 26) return { label, closetCondition: 'caluroso' };
  if (tempC <= 15) return { label, closetCondition: 'frio' };
  return { label, closetCondition: 'templado' };
}

/**
 * Obtiene clima real en vivo desde Open-Meteo (100% gratuito, sin API key).
 */
export async function fetchLiveWeather(
  latitude: number,
  longitude: number,
  locationName: string
): Promise<LiveWeatherData> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      latitude
    )}&longitude=${encodeURIComponent(
      longitude
    )}&current=temperature_2m,apparent_temperature,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('No se pudo consultar el clima en vivo.');
  }

  const data = (await res.json()) as {
    current?: {
      temperature_2m?: number;
      apparent_temperature?: number;
      weather_code?: number;
    };
    daily?: {
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
    };
  };

  const temp = Math.round(data.current?.temperature_2m ?? 21);
  const apparent = Math.round(data.current?.apparent_temperature ?? temp);
  const code = data.current?.weather_code ?? 0;
  const maxVal = data.daily?.temperature_2m_max?.[0];
  const minVal = data.daily?.temperature_2m_min?.[0];
  const mapped = mapWmoWeather(code, temp);

  return {
    temperature: temp,
    apparentTemperature: apparent,
    tempMax: typeof maxVal === 'number' ? Math.round(maxVal) : null,
    tempMin: typeof minVal === 'number' ? Math.round(minVal) : null,
    weatherCode: code,
    conditionLabel: mapped.label,
    closetCondition: mapped.closetCondition,
    locationName,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Respaldo automático de ubicación aproximada por IP (HTTPS sin API key)
 * cuando Safari/iPad no entrega GPS.
 */
export async function fetchApproximateLocationByIp(): Promise<{
  name: string;
  latitude: number;
  longitude: number;
} | null> {
  try {
    const res = await fetch('https://get.geojs.io/v1/ip/geo.json');
    if (!res.ok) return null;
    const data = (await res.json()) as {
      city?: string;
      region?: string;
      latitude?: string;
      longitude?: string;
    };
    const lat = Number(data.latitude);
    const lon = Number(data.longitude);
    if (Number.isNaN(lat) || Number.isNaN(lon)) return null;
    const name = data.city || data.region || 'Tu ciudad';
    return { name, latitude: lat, longitude: lon };
  } catch {
    return null;
  }
}

/**
 * Busca coordenadas por nombre de ciudad usando Open-Meteo Geocoding (sin API key).
 */
export async function geocodeCity(
  cityQuery: string
): Promise<{ name: string; latitude: number; longitude: number } | null> {
  const cleaned = cityQuery.trim();
  if (cleaned.length < 2) return null;

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    cleaned
  )}&count=1&language=es&format=json`;
  const res = await fetch(url);
  if (!res.ok) return null;

  const data = (await res.json()) as {
    results?: Array<{
      name: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };

  const first = data.results?.[0];
  if (!first) return null;

  const label = [first.name, first.admin1].filter(Boolean).join(', ');
  return {
    name: label,
    latitude: first.latitude,
    longitude: first.longitude,
  };
}
