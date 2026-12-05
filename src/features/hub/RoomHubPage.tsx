import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarCheck2,
  Camera,
  Check,
  CheckCircle2,
  CloudRain,
  CloudSun,
  Droplets,
  Dumbbell,
  ExternalLink,
  Eye,
  EyeOff,
  Layers,
  LayoutGrid,
  Lightbulb,
  MapPin,
  Maximize2,
  Minimize2,
  Moon,
  Music2,
  Pause,
  Play,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Settings2,
  Shirt,
  Snowflake,
  Sparkles,
  Sun,
  SwitchCamera,
  Timer,
  Trash2,
  Video,
  VideoOff,
  WashingMachine,
} from 'lucide-react';
import { Toast, type ToastMessage } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import { fetchUserGarments } from '../../services/closetService';
import { fetchUserOutfits } from '../../services/outfitService';
import { fetchUsageRecords } from '../../services/usageService';
import {
  buildAppleShortcutUrl,
  DEFAULT_WIDGET_LAYOUT,
  fetchApproximateLocationByIp,
  fetchLiveWeather,
  loadRoomHubConfig,
  loadRoomTasks,
  saveRoomHubConfig,
  saveRoomTasks,
  toAppleMusicEmbedUrl,
  type HubWidgetId,
  type HubWidgetLayoutItem,
  type LiveWeatherData,
  type RoomHubConfig,
  type RoomTask,
  type ShortcutTileConfig,
} from '../../services/roomHubService';
import { generateOutfitRecommendations } from '../generator/outfitEngine';
import { OutfitCollage } from '../outfits/OutfitCollage';
import { HubSettingsModal } from './HubSettingsModal';
import { RoomCalendarCard } from './RoomCalendarCard';
import type {
  Garment,
  Outfit,
  OutfitItemView,
  UsageRecord,
  WeatherCondition,
} from '../../types/domain';
import './RoomHubPage.css';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

const WEATHER_ICONS: Record<WeatherCondition, typeof Sun> = {
  caluroso: Sun,
  templado: CloudSun,
  frio: Snowflake,
  lluvioso: CloudRain,
};

const WIDGET_LABELS: Record<HubWidgetId, string> = {
  calendar: 'Calendario',
  lights: 'Luces CozyLife',
  closet: 'MiCloset',
  music: 'Apple Music',
  camera: 'Cámara / Espejo',
  tasks: 'Pendientes',
};

function garmentsToCollageItems(garments: Garment[]): OutfitItemView[] {
  return garments.map((g) => ({
    link_id: g.id,
    garment_id: g.id,
    is_deleted: false,
    name: g.name,
    category_name: g.category_name,
    subcategory: g.subcategory,
    color: g.color,
    image_path: g.image_path,
    image_url: g.image_url,
    cleanliness_status: g.cleanliness_status,
    garment: g,
  }));
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.75);
  } catch {
    // Ignorar si el navegador bloquea audio automático
  }
}

function LiveWallClock({
  roomTitle,
  displayName,
}: {
  roomTitle: string;
  displayName?: string;
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const timeString = now.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const secondsString = String(now.getSeconds()).padStart(2, '0');
  const dateString = now.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="hub-hero-clock-row">
      <div className="hub-giant-clock" aria-label={`Hora actual ${timeString}`}>
        <span>{timeString}</span>
        <small>:{secondsString}</small>
      </div>
      <div className="hub-clock-details">
        <span className="hub-room-badge">
          {roomTitle}
          {displayName ? ` · ${displayName}` : ''}
        </span>
        <p className="hub-date-large">{dateString}</p>
      </div>
    </div>
  );
}

function isNightHours(date: Date): boolean {
  const hour = date.getHours();
  return hour >= 22 || hour < 7;
}

function IdleClockScreen({
  temperature,
  conditionLabel,
  initialNightMode,
  onWake,
}: {
  temperature?: number;
  conditionLabel?: string;
  initialNightMode: boolean;
  onWake: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [shiftIdx, setShiftIdx] = useState(0);
  // Se activa automáticamente si ya estaba en Modo Noche o entre 22:00 y 07:00
  const [idleNight, setIdleNight] = useState(
    () => initialNightMode || isNightHours(new Date())
  );

  // Actualizar solo al cambio de minuto (ahorra 60x ciclos de CPU frente a 1s)
  useEffect(() => {
    let intervalId: number | undefined;
    const msUntilNextMinute =
      (60 - new Date().getSeconds()) * 1000 - new Date().getMilliseconds();

    const timeoutId = window.setTimeout(() => {
      setNow(new Date());
      setShiftIdx((prev) => (prev + 1) % 6);
      intervalId = window.setInterval(() => {
        setNow(new Date());
        setShiftIdx((prev) => (prev + 1) % 6);
      }, 60_000);
    }, Math.max(250, msUntilNextMinute));

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, []);

  // Desplazamiento sutil anti-quemado de pantalla (pixel shift)
  const shifts = [
    { x: 0, y: 0 },
    { x: 10, y: -6 },
    { x: -10, y: 8 },
    { x: 8, y: 10 },
    { x: -8, y: -8 },
    { x: 4, y: 4 },
  ];
  const offset = shifts[shiftIdx] ?? shifts[0];

  const timeString = now.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const dateString = now.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div
      className={`hub-idle-screen ${idleNight ? 'is-idle-night' : ''}`}
      role="button"
      tabIndex={0}
      aria-label="Modo ahorro de energía activo. Toca cualquier parte para abrir el menú principal."
      onClick={(e) => {
        e.stopPropagation();
        onWake();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          e.preventDefault();
          onWake();
        }
      }}
    >
      <button
        type="button"
        className="hub-idle-night-toggle"
        aria-label={
          idleNight
            ? 'Cambiar a reloj IDLE blanco'
            : 'Activar modo nocturno rojo para dormir'
        }
        onClick={(e) => {
          e.stopPropagation();
          setIdleNight((prev) => !prev);
        }}
      >
        {idleNight ? <Sun size={15} /> : <Moon size={15} />}
        <span>{idleNight ? 'Nocturno activo' : 'Modo nocturno'}</span>
      </button>

      <div
        className="hub-idle-center"
        style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
      >
        <div className="hub-idle-time">{timeString}</div>
        <div className="hub-idle-meta">
          <span>{dateString}</span>
          {typeof temperature === 'number' && (
            <>
              <span className="hub-idle-dot">·</span>
              <span>
                {temperature}°C{conditionLabel ? ` ${conditionLabel}` : ''}
              </span>
            </>
          )}
        </div>
      </div>

      <span className="hub-idle-hint">Toca la pantalla para abrir el menú</span>
    </div>
  );
}

export function RoomHubPage() {
  const { profile, session } = useAuth();
  const userId = session?.user.id ?? '';

  // Configuración del panel iPad + modo edición de widgets + Modo IDLE
  const [config, setConfig] = useState<RoomHubConfig>(() => loadRoomHubConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editLayoutMode, setEditLayoutMode] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [isIdle, setIsIdle] = useState(false);

  // Clima real (Open-Meteo + respaldo GeoJS IP)
  const [weather, setWeather] = useState<LiveWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  // Datos reales de MiCloset
  const [garments, setGarments] = useState<Garment[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [usageRecords, setUsageRecords] = useState<UsageRecord[]>([]);

  // Wake Lock
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  // Cámara local: frontal por defecto + cambio entre frontal/trasera o dispositivos
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [camRefreshNonce, setCamRefreshNonce] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Temporizador de enfoque (Pomodoro)
  const [timerPresetMin, setTimerPresetMin] = useState(25);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Tareas rápidas del cuarto
  const [tasks, setTasks] = useState<RoomTask[]>(() => loadRoomTasks());
  const [newTaskText, setNewTaskText] = useState('');

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  // Tick de temporizador
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playGentleChime();
          showToast('success', 'Temporizador completado.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, showToast]);

  // Enlazar stream de cámara al <video> de forma segura en iPadOS Safari
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (activeStream) {
      videoEl.srcObject = activeStream;
      void videoEl.play().catch(() => {
        // iOS puede requerir interacción directa; muted+playsInline lo habilita
      });
    } else {
      videoEl.srcObject = null;
    }
  }, [activeStream]);

  // Limpiar cámara y WakeLock al desmontar
  useEffect(() => {
    return () => {
      activeStream?.getTracks().forEach((t) => t.stop());
      if (wakeLockRef.current) {
        void wakeLockRef.current.release();
      }
    };
  }, [activeStream]);

  // Al entrar a Modo IDLE, detener cámara espejo para ahorrar energía real
  const enterIdleMode = useCallback(() => {
    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      setActiveStream(null);
    }
    setEditLayoutMode(false);
    setSettingsOpen(false);
    setIsIdle(true);
  }, [activeStream]);

  // Temporizador automático de inactividad hacia Modo IDLE
  useEffect(() => {
    if (
      isIdle ||
      settingsOpen ||
      editLayoutMode ||
      config.idleTimeoutMinutes <= 0
    ) {
      return;
    }

    const timeoutMs = config.idleTimeoutMinutes * 60_000;
    let timerId = window.setTimeout(enterIdleMode, timeoutMs);

    const resetInactivity = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(enterIdleMode, timeoutMs);
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'wheel',
    ];
    events.forEach((evt) =>
      window.addEventListener(evt, resetInactivity, { passive: true })
    );

    return () => {
      window.clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetInactivity));
    };
  }, [
    config.idleTimeoutMinutes,
    editLayoutMode,
    enterIdleMode,
    isIdle,
    settingsOpen,
  ]);

  // Cargar datos reales de MiCloset
  useEffect(() => {
    if (!userId) return;
    let active = true;
    Promise.all([fetchUserGarments(userId), fetchUsageRecords(userId)])
      .then(async ([gList, uList]) => {
        if (!active) return;
        const oList = await fetchUserOutfits(userId, gList);
        if (!active) return;
        setGarments(gList);
        setOutfits(oList);
        setUsageRecords(uList);
      })
      .catch(() => {
        // Mantiene estado seguro
      });
    return () => {
      active = false;
    };
  }, [userId]);

  // Clima real con respaldo automático GeoJS -> Open-Meteo
  const refreshWeather = useCallback(async () => {
    setWeatherLoading(true);
    setWeatherError(null);

    try {
      if (config.latitude !== null && config.longitude !== null) {
        const live = await fetchLiveWeather(
          config.latitude,
          config.longitude,
          config.cityName
        );
        setWeather(live);
        return;
      }

      const gpsCoords = await new Promise<{ lat: number; lon: number } | null>(
        (resolve) => {
          if (!('geolocation' in navigator)) {
            resolve(null);
            return;
          }
          navigator.geolocation.getCurrentPosition(
            (pos) =>
              resolve({
                lat: pos.coords.latitude,
                lon: pos.coords.longitude,
              }),
            () => resolve(null),
            { timeout: 3500, maximumAge: 10 * 60 * 1000 }
          );
        }
      );

      if (gpsCoords) {
        const live = await fetchLiveWeather(
          gpsCoords.lat,
          gpsCoords.lon,
          'Tu ubicación'
        );
        setWeather(live);
        return;
      }

      const ipLoc = await fetchApproximateLocationByIp();
      if (ipLoc) {
        const live = await fetchLiveWeather(
          ipLoc.latitude,
          ipLoc.longitude,
          ipLoc.name
        );
        setWeather(live);
        return;
      }

      setWeatherError('Toca para elegir tu ciudad');
    } catch {
      setWeatherError('No se pudo obtener el clima');
    } finally {
      setWeatherLoading(false);
    }
  }, [config.cityName, config.latitude, config.longitude]);

  useEffect(() => {
    void refreshWeather();
    const interval = window.setInterval(() => {
      void refreshWeather();
    }, 20 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [refreshWeather]);

  const toggleWakeLock = async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) {
      showToast(
        'error',
        'Ajusta "Bloqueo automático → Nunca" en Ajustes del iPad para pantalla fija.'
      );
      return;
    }

    if (wakeLockActive && wakeLockRef.current) {
      await wakeLockRef.current.release();
      wakeLockRef.current = null;
      setWakeLockActive(false);
      showToast('success', 'Bloqueo de pantalla restaurado.');
      return;
    }

    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      showToast('success', 'Pantalla fija activa para modo pared.');
    } catch {
      showToast('error', 'No se pudo activar pantalla fija.');
    }
  };

  /**
   * Inicia la cámara local priorizando estrictamente la cámara FRONTAL ('user'),
   * o un deviceId específico cuando el usuario cambia de cámara.
   */
  const startLocalCamera = async (
    targetFacing: 'user' | 'environment',
    specificDeviceId?: string
  ) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('error', 'Este navegador no permite acceso a la cámara local.');
      return;
    }

    // Detener stream anterior antes de cambiar (obligatorio en iPadOS Safari)
    activeStream?.getTracks().forEach((t) => t.stop());

    let stream: MediaStream | null = null;

    try {
      if (specificDeviceId) {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: specificDeviceId } },
          audio: false,
        });
      } else {
        // Primero intentar exact facingMode (garantiza cámara frontal en iPad/iPhone)
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { exact: targetFacing } },
            audio: false,
          });
        } catch {
          // Respaldo para computadoras con una sola webcam
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: targetFacing } },
            audio: false,
          });
        }
      }

      setActiveStream(stream);
      setCameraFacing(targetFacing);

      const trackSettings = stream.getVideoTracks()[0]?.getSettings();
      if (trackSettings?.deviceId) {
        setActiveDeviceId(trackSettings.deviceId);
      }

      // Listar cámaras disponibles para permitir alternar entre todas
      if (navigator.mediaDevices.enumerateDevices) {
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const cams = allDevices.filter((d) => d.kind === 'videoinput');
        setVideoDevices(cams);
      }
    } catch {
      setActiveStream(null);
      showToast('error', 'No se pudo abrir esa cámara o permiso denegado.');
    }
  };

  const stopLocalCamera = () => {
    activeStream?.getTracks().forEach((t) => t.stop());
    setActiveStream(null);
  };

  const handleSwitchCamera = async () => {
    // En iPad/iPhone alternar primero entre frontal ('user') y trasera ('environment')
    if (videoDevices.length > 2 && activeDeviceId) {
      const idx = videoDevices.findIndex((d) => d.deviceId === activeDeviceId);
      const nextDev = videoDevices[(idx + 1) % videoDevices.length];
      const looksRear = /back|rear|trasera|environment/i.test(nextDev.label);
      await startLocalCamera(
        looksRear ? 'environment' : 'user',
        nextDev.deviceId
      );
      showToast(
        'success',
        `Cámara cambiada: ${nextDev.label || (looksRear ? 'Trasera' : 'Frontal')}`
      );
      return;
    }

    const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
    await startLocalCamera(nextFacing);
    showToast(
      'success',
      nextFacing === 'user'
        ? 'Cámara frontal activada (modo espejo).'
        : 'Cámara trasera activada.'
    );
  };

  const handleRunShortcut = (tile: ShortcutTileConfig) => {
    if (!tile.shortcutName.trim()) {
      setSettingsOpen(true);
      showToast('error', `Configura el nombre del atajo para "${tile.label}".`);
      return;
    }
    const url = buildAppleShortcutUrl(tile.shortcutName);
    showToast('success', `Ejecutando atajo «${tile.shortcutName}»...`);
    window.location.href = url;
  };

  const persistConfig = (next: RoomHubConfig) => {
    setConfig(next);
    saveRoomHubConfig(next);
  };

  const handleSaveConfig = (next: RoomHubConfig) => {
    persistConfig(next);
    showToast('success', 'Configuración del Panel iPad guardada.');
  };

  // Edición de tamaño y orden de widgets
  const updateWidgetLayout = (
    id: HubWidgetId,
    patch: Partial<HubWidgetLayoutItem>
  ) => {
    const nextLayout = config.widgetLayout.map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    persistConfig({ ...config, widgetLayout: nextLayout });
  };

  const moveWidget = (id: HubWidgetId, direction: -1 | 1) => {
    const list = [...config.widgetLayout];
    const index = list.findIndex((item) => item.id === id);
    const target = index + direction;
    if (index === -1 || target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    persistConfig({ ...config, widgetLayout: list });
  };

  const resetWidgetLayout = () => {
    persistConfig({ ...config, widgetLayout: DEFAULT_WIDGET_LAYOUT });
    showToast('success', 'Diseño de widgets restablecido.');
  };

  const handleAddTask = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newTaskText.trim();
    if (!cleaned) return;
    const next = [
      { id: `${Date.now()}`, text: cleaned, done: false },
      ...tasks,
    ];
    setTasks(next);
    saveRoomTasks(next);
    setNewTaskText('');
  };

  const toggleTask = (id: string) => {
    const next = tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    setTasks(next);
    saveRoomTasks(next);
  };

  const removeTask = (id: string) => {
    const next = tasks.filter((t) => t.id !== id);
    setTasks(next);
    saveRoomTasks(next);
  };

  const closetRecommendation = useMemo(() => {
    return generateOutfitRecommendations({
      garments,
      outfits,
      usageRecords,
      occasion: 'cualquiera',
      weather: weather?.closetCondition ?? 'templado',
      limit: 1,
    });
  }, [garments, outfits, usageRecords, weather?.closetCondition]);

  const topRec = closetRecommendation.recommendations[0] ?? null;
  const cleanCount = garments.filter((g) => g.cleanliness_status === 'clean').length;
  const dirtyCount = garments.filter((g) => g.cleanliness_status === 'dirty').length;
  const laundryCount = garments.filter(
    (g) => g.cleanliness_status === 'laundry'
  ).length;

  const lightShortcuts = config.shortcuts.filter((s) => s.group === 'lights');
  const musicShortcuts = config.shortcuts.filter((s) => s.group === 'speaker');
  const appleMusicEmbedUrl = toAppleMusicEmbedUrl(config.appleMusicUrl);

  const timerMins = String(Math.floor(timerSecondsLeft / 60)).padStart(2, '0');
  const timerSecs = String(timerSecondsLeft % 60).padStart(2, '0');
  const WeatherIcon = WEATHER_ICONS[weather?.closetCondition ?? 'templado'];

  const renderWidgetContent = (widgetId: HubWidgetId) => {
    switch (widgetId) {
      case 'calendar':
        return (
          <RoomCalendarCard
            googleClientId={config.googleClientId}
            selectedGoogleCalendarIds={config.selectedGoogleCalendarIds}
            calendarFeeds={config.calendarFeeds}
            onChangeSelectedGoogleCalendars={(ids) =>
              persistConfig({ ...config, selectedGoogleCalendarIds: ids })
            }
            onToggleFeedEnabled={(feedId) => {
              const nextFeeds = config.calendarFeeds.map((f) =>
                f.id === feedId ? { ...f, enabled: !f.enabled } : f
              );
              persistConfig({ ...config, calendarFeeds: nextFeeds });
            }}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        );

      case 'lights':
        return (
          <>
            <div className="hub-card-header">
              <div className="hub-card-title">
                <Lightbulb size={18} />
                <h2>Luces · CozyLife</h2>
              </div>
              <button
                type="button"
                className="hub-card-link-btn"
                onClick={() => setSettingsOpen(true)}
              >
                Editar atajos
              </button>
            </div>

            <div className="shortcut-tiles-grid">
              {lightShortcuts.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  className={`shortcut-tile accent-${tile.accent}`}
                  onClick={() => handleRunShortcut(tile)}
                >
                  <span className="shortcut-tile-icon">
                    <Lightbulb size={19} />
                  </span>
                  <strong>{tile.label}</strong>
                  <span>{tile.shortcutName || 'Sin atajo asignado'}</span>
                </button>
              ))}
            </div>
          </>
        );

      case 'closet':
        return (
          <>
            <div className="hub-card-header">
              <div className="hub-card-title">
                <Sparkles size={18} />
                <h2>MiCloset · Outfit sugerido hoy</h2>
              </div>
              <Link to="/generator" className="hub-card-link">
                Ver Top 5 <ArrowRight size={14} />
              </Link>
            </div>

            <div className="hub-closet-body">
              {topRec ? (
                <div className="hub-outfit-preview">
                  <div className="hub-outfit-collage">
                    <OutfitCollage
                      name={topRec.suggestedName}
                      items={garmentsToCollageItems(topRec.garments)}
                    />
                    <span className="hub-score-pill">
                      {topRec.totalScore}% compatible
                    </span>
                  </div>
                  <div className="hub-outfit-copy">
                    <h3>{topRec.suggestedName}</h3>
                    <p>{topRec.reasons[0]}</p>
                    <div className="hub-closet-status-pills">
                      <span className="mini-stat stat-clean">
                        <CheckCircle2 size={13} /> {cleanCount} limpias
                      </span>
                      <span className="mini-stat stat-dirty">
                        <Droplets size={13} /> {dirtyCount} sucias
                      </span>
                      <span className="mini-stat stat-laundry">
                        <WashingMachine size={13} /> {laundryCount} lavandería
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="hub-closet-empty">
                  <Shirt size={26} />
                  <div>
                    <strong>Tu clóset digital está listo</strong>
                    <p>
                      Tienes {garments.length} prendas registradas. Agrega prendas
                      limpias para ver tu outfit sugerido aquí cada mañana.
                    </p>
                  </div>
                </div>
              )}

              <div className="hub-closet-shortcuts">
                <Link to="/generator" className="hub-nav-tile">
                  <Sparkles size={18} />
                  <span>¿Qué me pongo hoy?</span>
                </Link>
                <Link to="/closet" className="hub-nav-tile">
                  <Shirt size={18} />
                  <span>Mi clóset ({garments.length})</span>
                </Link>
                <Link to="/outfits" className="hub-nav-tile">
                  <Layers size={18} />
                  <span>Outfits ({outfits.length})</span>
                </Link>
                <Link to="/registro" className="hub-nav-tile">
                  <CalendarCheck2 size={18} />
                  <span>Registro y limpieza</span>
                </Link>
              </div>
            </div>
          </>
        );

      case 'music':
        return (
          <>
            <div className="hub-card-header">
              <div className="hub-card-title">
                <span className="apple-music-badge" aria-hidden="true">
                  <Music2 size={15} />
                </span>
                <h2>Apple Music</h2>
              </div>
              <div className="camera-header-actions">
                <a
                  href="music://"
                  className="hub-card-link"
                  title="Abrir app Apple Music en iPad"
                >
                  Abrir Music
                  <ExternalLink size={13} />
                </a>
                <button
                  type="button"
                  className="hub-card-link-btn"
                  onClick={() => setSettingsOpen(true)}
                >
                  Playlist
                </button>
              </div>
            </div>

            {appleMusicEmbedUrl ? (
              <div className="apple-music-embed-wrap">
                <iframe
                  title="Reproductor Apple Music"
                  allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write"
                  sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-top-navigation-by-user-activation"
                  src={appleMusicEmbedUrl}
                  className="apple-music-iframe"
                />
              </div>
            ) : (
              <div className="apple-music-cta">
                <p>
                  Abre Apple Music directo en tu iPad o pega una playlist en{' '}
                  <strong>Configurar</strong> para ver y reproducir tu música aquí.
                </p>
                <div className="apple-music-cta-btns">
                  <a href="music://" className="btn btn-music btn-sm">
                    <Music2 size={15} />
                    Abrir Apple Music
                  </a>
                  <button
                    type="button"
                    className="btn btn-subtle btn-sm"
                    onClick={() => setSettingsOpen(true)}
                  >
                    Vincular playlist
                  </button>
                </div>
              </div>
            )}

            {musicShortcuts.length > 0 && (
              <div className="speaker-tiles-row">
                {musicShortcuts.map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    className={`shortcut-tile shortcut-tile-compact accent-${tile.accent}`}
                    onClick={() => handleRunShortcut(tile)}
                  >
                    <span className="shortcut-tile-icon">
                      <Music2 size={16} />
                    </span>
                    <div>
                      <strong>{tile.label}</strong>
                      <span>{tile.shortcutName || 'Configurar'}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="focus-timer-box">
              <div className="focus-timer-top">
                <span className="focus-timer-label">
                  <Timer size={15} />
                  Temporizador
                </span>
                <div className="timer-presets">
                  {[5, 15, 25, 45].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      className={`preset-btn ${
                        timerPresetMin === mins ? 'is-active' : ''
                      }`}
                      onClick={() => {
                        setTimerRunning(false);
                        setTimerPresetMin(mins);
                        setTimerSecondsLeft(mins * 60);
                      }}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              <div className="focus-timer-main">
                <span className="timer-readout">
                  {timerMins}:{timerSecs}
                </span>
                <div className="timer-controls">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      if (timerSecondsLeft === 0) {
                        setTimerSecondsLeft(timerPresetMin * 60);
                      }
                      setTimerRunning((prev) => !prev);
                    }}
                  >
                    {timerRunning ? <Pause size={15} /> : <Play size={15} />}
                    {timerRunning ? 'Pausar' : 'Iniciar'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-subtle btn-sm"
                    aria-label="Reiniciar temporizador"
                    onClick={() => {
                      setTimerRunning(false);
                      setTimerSecondsLeft(timerPresetMin * 60);
                    }}
                  >
                    <RotateCcw size={15} />
                  </button>
                </div>
              </div>
            </div>
          </>
        );

      case 'camera':
        return (
          <>
            <div className="hub-card-header">
              <div className="hub-card-title">
                <Camera size={18} />
                <h2>
                  {activeStream
                    ? cameraFacing === 'user'
                      ? 'Espejo · Cámara frontal'
                      : 'Vista · Cámara trasera'
                    : config.cameraName}
                </h2>
              </div>
              <div className="camera-header-actions">
                {config.cameraUrl && !activeStream && (
                  <button
                    type="button"
                    className="hub-card-link-btn"
                    onClick={() => setCamRefreshNonce((n) => n + 1)}
                  >
                    Recargar
                  </button>
                )}
                <button
                  type="button"
                  className="hub-card-link-btn"
                  onClick={() => setSettingsOpen(true)}
                >
                  Configurar
                </button>
              </div>
            </div>

            {activeStream ? (
              <div className="camera-viewport">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`camera-video ${
                    cameraFacing === 'user' ? 'is-mirrored' : ''
                  }`}
                />
                <div className="camera-overlay-controls">
                  <button
                    type="button"
                    className="camera-overlay-btn"
                    onClick={() => void handleSwitchCamera()}
                  >
                    <SwitchCamera size={14} />
                    Cambiar cámara
                  </button>
                  <button
                    type="button"
                    className="camera-overlay-btn camera-overlay-danger"
                    onClick={stopLocalCamera}
                  >
                    <VideoOff size={14} />
                    Detener
                  </button>
                </div>
              </div>
            ) : config.cameraUrl ? (
              <div className="camera-viewport">
                {config.cameraMode === 'iframe' ? (
                  <iframe
                    key={camRefreshNonce}
                    src={config.cameraUrl}
                    title={config.cameraName}
                    className="camera-iframe"
                    allow="autoplay; fullscreen"
                  />
                ) : (
                  <img
                    src={`${config.cameraUrl}${
                      config.cameraUrl.includes('?') ? '&' : '?'
                    }_t=${camRefreshNonce}`}
                    alt={config.cameraName}
                    className="camera-img"
                  />
                )}
                <div className="camera-overlay-controls">
                  <button
                    type="button"
                    className="camera-overlay-btn"
                    onClick={() => void startLocalCamera('user')}
                  >
                    <Video size={14} />
                    Espejo frontal
                  </button>
                </div>
              </div>
            ) : (
              <div className="camera-empty-box">
                <Camera size={26} />
                <p>
                  Usa la cámara frontal de tu iPad como espejo para revisar tu
                  outfit (puedes alternar frontal/trasera) o conecta una cámara IP.
                </p>
                <div className="camera-empty-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void startLocalCamera('user')}
                  >
                    <Video size={15} />
                    Abrir espejo frontal
                  </button>
                  <button
                    type="button"
                    className="btn btn-subtle btn-sm"
                    onClick={() => setSettingsOpen(true)}
                  >
                    URL de cámara IP
                  </button>
                </div>
              </div>
            )}
          </>
        );

      case 'tasks':
        return (
          <>
            <div className="hub-card-header">
              <div className="hub-card-title">
                <CheckCircle2 size={18} />
                <h2>Pendientes del cuarto</h2>
              </div>
              <span className="hub-count-muted">
                {tasks.filter((t) => !t.done).length} pendientes
              </span>
            </div>

            <form className="hub-task-form" onSubmit={handleAddTask}>
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="Ej. Sacar ropa de la secadora, cargar audífonos..."
                maxLength={80}
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                aria-label="Agregar pendiente"
              >
                <Plus size={16} />
              </button>
            </form>

            {tasks.length === 0 ? (
              <p className="hub-tasks-empty">
                Sin pendientes. Agrega recordatorios rápidos para verlos siempre en la
                pared.
              </p>
            ) : (
              <ul className="hub-tasks-list">
                {tasks.map((task) => (
                  <li
                    key={task.id}
                    className={`hub-task-row ${task.done ? 'is-done' : ''}`}
                  >
                    <button
                      type="button"
                      className="hub-task-check"
                      aria-label={
                        task.done ? 'Marcar pendiente' : 'Marcar completado'
                      }
                      onClick={() => toggleTask(task.id)}
                    >
                      {task.done && <Check size={13} strokeWidth={3} />}
                    </button>
                    <span>{task.text}</span>
                    <button
                      type="button"
                      className="hub-task-del"
                      aria-label="Eliminar pendiente"
                      onClick={() => removeTask(task.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        );
    }
  };

  // En Modo IDLE desmontar los widgets pesados para reducir al mínimo consumo de CPU/GPU/batería
  if (isIdle) {
    return (
      <IdleClockScreen
        temperature={weather?.temperature}
        conditionLabel={weather?.conditionLabel}
        initialNightMode={nightMode}
        onWake={() => setIsIdle(false)}
      />
    );
  }

  return (
    <div className={`room-hub-shell ${nightMode ? 'is-night' : ''}`}>
      <div className="room-hub-container">
        {/* HERO SUPERIOR: Reloj GIGANTE de pared + Tarjeta de Clima en Vivo + Controles */}
        <header className="hub-hero">
          <div className="hub-hero-clock-card">
            <LiveWallClock
              roomTitle={config.roomTitle}
              displayName={profile?.display_name}
            />

            <div className="hub-toolbar-strip">
              <button
                type="button"
                className="hub-icon-pill"
                onClick={enterIdleMode}
                title="Activar modo ahorro de energía (solo reloj)"
              >
                <Power size={15} />
                <span>Modo IDLE</span>
              </button>

              <button
                type="button"
                className={`hub-icon-pill ${editLayoutMode ? 'is-on' : ''}`}
                onClick={() => setEditLayoutMode((prev) => !prev)}
              >
                <LayoutGrid size={15} />
                <span>{editLayoutMode ? 'Listo' : 'Editar widgets'}</span>
              </button>

              {editLayoutMode && (
                <button
                  type="button"
                  className="hub-icon-pill"
                  onClick={resetWidgetLayout}
                >
                  <RotateCcw size={14} />
                  <span>Restablecer</span>
                </button>
              )}

              <button
                type="button"
                className={`hub-icon-pill ${wakeLockActive ? 'is-on' : ''}`}
                onClick={() => void toggleWakeLock()}
              >
                {wakeLockActive ? <Eye size={15} /> : <EyeOff size={15} />}
                <span>Pantalla fija</span>
              </button>

              <button
                type="button"
                className={`hub-icon-pill ${nightMode ? 'is-on' : ''}`}
                onClick={() => setNightMode((prev) => !prev)}
              >
                {nightMode ? <Sun size={15} /> : <Moon size={15} />}
                <span>{nightMode ? 'Modo Día' : 'Modo Noche'}</span>
              </button>

              <button
                type="button"
                className="hub-icon-pill"
                onClick={() => setSettingsOpen(true)}
              >
                <Settings2 size={15} />
                <span>Configurar</span>
              </button>

              <Link
                to="/gym"
                className="hub-icon-pill"
                onClick={() => {
                  try {
                    sessionStorage.setItem('micloset-stay-in-closet', '1');
                  } catch {
                    // Ignorar
                  }
                }}
              >
                <Dumbbell size={15} />
                <span>MiGym</span>
              </Link>

              <Link
                to="/"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  try {
                    sessionStorage.setItem('micloset-stay-in-closet', '1');
                  } catch {
                    // Ignorar
                  }
                }}
              >
                <Shirt size={15} />
                Abrir MiCloset
              </Link>
            </div>
          </div>

          {/* Tarjeta destacada de Clima en Vivo */}
          <div className="hub-weather-card">
            <div className="hub-weather-card-top">
              <span className="hub-weather-loc">
                <MapPin size={14} />
                {weather?.locationName ?? config.cityName}
              </span>
              <div className="hub-weather-controls">
                <button
                  type="button"
                  className="hub-mini-icon-btn"
                  aria-label="Actualizar clima"
                  onClick={() => void refreshWeather()}
                >
                  <RefreshCw
                    size={14}
                    className={weatherLoading ? 'spin' : ''}
                  />
                </button>
                <button
                  type="button"
                  className="hub-card-link-btn"
                  onClick={() => setSettingsOpen(true)}
                >
                  Ciudad
                </button>
              </div>
            </div>

            {weather ? (
              <div className="hub-weather-main">
                <div className="hub-weather-temp-group">
                  <span className="hub-weather-icon-big">
                    <WeatherIcon size={36} strokeWidth={1.75} />
                  </span>
                  <span className="hub-weather-temp">{weather.temperature}°</span>
                </div>
                <div className="hub-weather-stats">
                  <strong>{weather.conditionLabel}</strong>
                  <span>Sensación {weather.apparentTemperature}°C</span>
                  {weather.tempMax !== null && weather.tempMin !== null && (
                    <span>
                      Máx {weather.tempMax}° · Mín {weather.tempMin}°
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="hub-weather-fallback">
                <span>
                  {weatherLoading
                    ? 'Cargando clima en vivo...'
                    : weatherError ?? 'Configura tu ciudad para ver el clima'}
                </span>
                <button
                  type="button"
                  className="btn btn-subtle btn-sm"
                  onClick={() => setSettingsOpen(true)}
                >
                  Elegir ciudad
                </button>
              </div>
            )}
          </div>
        </header>

        {/* BENTO GRID PERSONALIZABLE (Calendario debajo del reloj por defecto) */}
        <main className="hub-bento-grid">
          {config.widgetLayout.map((item, idx) => (
            <section
              key={item.id}
              aria-label={WIDGET_LABELS[item.id]}
              className={`hub-card hub-span-${item.colSpan} ${
                item.tall ? 'hub-tall' : ''
              } ${editLayoutMode ? 'is-editing' : ''}`}
            >
              {editLayoutMode && (
                <div className="widget-edit-bar">
                  <span className="widget-edit-name">
                    {WIDGET_LABELS[item.id]}
                  </span>

                  <div className="widget-edit-controls">
                    <div
                      className="size-pills"
                      role="group"
                      aria-label="Cambiar ancho del widget"
                    >
                      {([1, 2, 3] as const).map((span) => (
                        <button
                          key={span}
                          type="button"
                          className={`size-pill-btn ${
                            item.colSpan === span ? 'is-active' : ''
                          }`}
                          onClick={() =>
                            updateWidgetLayout(item.id, { colSpan: span })
                          }
                        >
                          {span === 1 ? 'S' : span === 2 ? 'M' : 'L'}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      className={`size-pill-btn ${item.tall ? 'is-active' : ''}`}
                      title={item.tall ? 'Altura normal' : 'Hacer más alto'}
                      onClick={() =>
                        updateWidgetLayout(item.id, { tall: !item.tall })
                      }
                    >
                      {item.tall ? (
                        <Minimize2 size={13} />
                      ) : (
                        <Maximize2 size={13} />
                      )}
                    </button>

                    <button
                      type="button"
                      className="size-pill-btn"
                      aria-label="Mover antes"
                      disabled={idx === 0}
                      onClick={() => moveWidget(item.id, -1)}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="size-pill-btn"
                      aria-label="Mover después"
                      disabled={idx === config.widgetLayout.length - 1}
                      onClick={() => moveWidget(item.id, 1)}
                    >
                      <ArrowDown size={13} />
                    </button>
                  </div>
                </div>
              )}

              {renderWidgetContent(item.id)}
            </section>
          ))}
        </main>
      </div>

      <HubSettingsModal
        open={settingsOpen}
        config={config}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
      />

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
