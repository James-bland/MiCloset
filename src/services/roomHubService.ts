import type { WeatherCondition } from '../types/domain';

export interface LiveWeatherData {
  temperature: number;
  apparentTemperature: number;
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
  accent: 'amber' | 'slate' | 'blue' | 'purple' | 'green';
}

export interface RoomTask {
  id: string;
  text: string;
  done: boolean;
}

export interface RoomHubConfig {
  defaultToHubOnThisDevice: boolean;
  roomTitle: string;
  cityName: string;
  latitude: number | null;
  longitude: number | null;
  cameraName: string;
  cameraUrl: string;
  cameraMode: 'image' | 'iframe';
  shortcuts: ShortcutTileConfig[];
}

const CONFIG_KEY = 'micloset-room-hub-config-v1';
const TASKS_KEY = 'micloset-room-hub-tasks-v1';

export const DEFAULT_HUB_CONFIG: RoomHubConfig = {
  defaultToHubOnThisDevice: false,
  roomTitle: 'Mi Cuarto',
  cityName: 'Ubicación actual',
  latitude: null,
  longitude: null,
  cameraName: 'Cámara del cuarto',
  cameraUrl: '',
  cameraMode: 'image',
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
      id: 'speaker-play',
      label: 'Reproducir música',
      subtitle: 'Bocina / AirPlay',
      shortcutName: 'Musica Cuarto',
      group: 'speaker',
      accent: 'green',
    },
    {
      id: 'speaker-pause',
      label: 'Pausar audio',
      subtitle: 'Detener reproducción',
      shortcutName: 'Pausar Musica',
      group: 'speaker',
      accent: 'slate',
    },
  ],
};

export function loadRoomHubConfig(): RoomHubConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_HUB_CONFIG;
    const parsed = JSON.parse(raw) as Partial<RoomHubConfig>;
    return {
      ...DEFAULT_HUB_CONFIG,
      ...parsed,
      shortcuts:
        Array.isArray(parsed.shortcuts) && parsed.shortcuts.length > 0
          ? parsed.shortcuts
          : DEFAULT_HUB_CONFIG.shortcuts,
    };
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

/**
 * Construye la URL nativa de Apple Shortcuts (Atajos) para iPadOS/iOS.
 */
export function buildAppleShortcutUrl(shortcutName: string): string {
  return `shortcuts://run-shortcut?name=${encodeURIComponent(shortcutName.trim())}`;
}

function mapWmoWeather(code: number, tempC: number): {
  label: string;
  closetCondition: WeatherCondition;
} {
  // Códigos WMO de Open-Meteo
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code)) {
    return { label: 'Lluvioso', closetCondition: 'lluvioso' };
  }
  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return { label: 'Nieve / Muy frío', closetCondition: 'frio' };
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
    )}&current=temperature_2m,apparent_temperature,weather_code&timezone=auto`;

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
  };

  const temp = Math.round(data.current?.temperature_2m ?? 21);
  const apparent = Math.round(data.current?.apparent_temperature ?? temp);
  const code = data.current?.weather_code ?? 0;
  const mapped = mapWmoWeather(code, temp);

  return {
    temperature: temp,
    apparentTemperature: apparent,
    weatherCode: code,
    conditionLabel: mapped.label,
    closetCondition: mapped.closetCondition,
    locationName,
    updatedAt: new Date().toISOString(),
  };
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
