import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck2,
  Camera,
  Check,
  CheckCircle2,
  CloudRain,
  CloudSun,
  Droplets,
  Eye,
  EyeOff,
  Layers,
  Lightbulb,
  Moon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  Shirt,
  Snowflake,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Video,
  VideoOff,
  Volume2,
  WashingMachine,
} from 'lucide-react';
import { Toast, type ToastMessage } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import { fetchUserGarments } from '../../services/closetService';
import { fetchUserOutfits } from '../../services/outfitService';
import { fetchUsageRecords } from '../../services/usageService';
import {
  buildAppleShortcutUrl,
  fetchLiveWeather,
  loadRoomHubConfig,
  loadRoomTasks,
  saveRoomHubConfig,
  saveRoomTasks,
  type LiveWeatherData,
  type RoomHubConfig,
  type RoomTask,
  type ShortcutTileConfig,
} from '../../services/roomHubService';
import { generateOutfitRecommendations } from '../generator/outfitEngine';
import { OutfitCollage } from '../outfits/OutfitCollage';
import { HubSettingsModal } from './HubSettingsModal';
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

export function RoomHubPage() {
  const { profile, session } = useAuth();
  const userId = session?.user.id ?? '';

  // Configuración del panel iPad
  const [config, setConfig] = useState<RoomHubConfig>(() => loadRoomHubConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [nightMode, setNightMode] = useState(false);

  // Reloj en vivo
  const [now, setNow] = useState(() => new Date());

  // Clima real (Open-Meteo)
  const [weather, setWeather] = useState<LiveWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  // Datos reales de MiCloset
  const [garments, setGarments] = useState<Garment[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [usageRecords, setUsageRecords] = useState<UsageRecord[]>([]);

  // Wake Lock (mantener pantalla del iPad encendida)
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  // Cámara local (espejo / monitor rápido si no hay IP cam configurada)
  const [localCamActive, setLocalCamActive] = useState(false);
  const [camRefreshNonce, setCamRefreshNonce] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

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

  // Tick de reloj cada segundo
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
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

  // Cargar clima real (ciudad fija o GPS)
  const refreshWeather = useCallback(async () => {
    setWeatherLoading(true);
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

      if ('geolocation' in navigator) {
        await new Promise<void>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              try {
                const live = await fetchLiveWeather(
                  pos.coords.latitude,
                  pos.coords.longitude,
                  'Tu ubicación'
                );
                setWeather(live);
              } catch {
                // Silencioso
              } finally {
                resolve();
              }
            },
            () => resolve(),
            { timeout: 6000 }
          );
        });
      }
    } catch {
      // Silencioso si no hay conexión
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

  // Limpiar cámara local y WakeLock al salir
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (wakeLockRef.current) {
        void wakeLockRef.current.release();
      }
    };
  }, []);

  const toggleWakeLock = async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) {
      showToast(
        'error',
        'Tu navegador no soporta Wake Lock; ajusta "Bloqueo automático" en Ajustes del iPad.'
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

  const toggleLocalCamera = async () => {
    if (localCamActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setLocalCamActive(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('error', 'Este navegador no permite acceso a la cámara local.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      setLocalCamActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      showToast('error', 'Permiso de cámara denegado o no disponible.');
    }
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

  const handleSaveConfig = (next: RoomHubConfig) => {
    setConfig(next);
    saveRoomHubConfig(next);
    showToast('success', 'Configuración del Panel iPad guardada.');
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

  // Recomendación #1 en vivo de MiCloset usando el clima real
  const closetRecommendation = useMemo(() => {
    const res = generateOutfitRecommendations({
      garments,
      outfits,
      usageRecords,
      occasion: 'cualquiera',
      weather: weather?.closetCondition ?? 'templado',
      limit: 1,
    });
    return res;
  }, [garments, outfits, usageRecords, weather?.closetCondition]);

  const topRec = closetRecommendation.recommendations[0] ?? null;
  const cleanCount = garments.filter((g) => g.cleanliness_status === 'clean').length;
  const dirtyCount = garments.filter((g) => g.cleanliness_status === 'dirty').length;
  const laundryCount = garments.filter(
    (g) => g.cleanliness_status === 'laundry'
  ).length;

  const lightShortcuts = config.shortcuts.filter((s) => s.group === 'lights');
  const speakerShortcuts = config.shortcuts.filter((s) => s.group === 'speaker');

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

  const timerMins = String(Math.floor(timerSecondsLeft / 60)).padStart(2, '0');
  const timerSecs = String(timerSecondsLeft % 60).padStart(2, '0');
  const WeatherIcon = WEATHER_ICONS[weather?.closetCondition ?? 'templado'];

  return (
    <div className={`room-hub-shell ${nightMode ? 'is-night' : ''}`}>
      <div className="room-hub-container">
        {/* Barra superior tipo StandBy / iPadOS */}
        <header className="hub-topbar">
          <div className="hub-clock-block">
            <div className="hub-clock-digits">
              <span>{timeString}</span>
              <small>:{secondsString}</small>
            </div>
            <div className="hub-clock-meta">
              <strong className="hub-room-name">
                {config.roomTitle}
                {profile?.display_name ? ` · ${profile.display_name}` : ''}
              </strong>
              <span className="hub-date-label">{dateString}</span>
            </div>
          </div>

          <div className="hub-top-actions">
            <button
              type="button"
              className="hub-weather-pill"
              onClick={() => void refreshWeather()}
              title="Actualizar clima en vivo"
            >
              <WeatherIcon size={18} />
              {weather ? (
                <>
                  <strong>{weather.temperature}°C</strong>
                  <span>
                    {weather.conditionLabel} · {weather.locationName}
                  </span>
                </>
              ) : (
                <span>
                  {weatherLoading
                    ? 'Consultando clima...'
                    : 'Configura tu ciudad para clima'}
                </span>
              )}
              <RefreshCw
                size={13}
                className={weatherLoading ? 'spin' : ''}
              />
            </button>

            <button
              type="button"
              className={`hub-icon-pill ${wakeLockActive ? 'is-on' : ''}`}
              onClick={() => void toggleWakeLock()}
              title="Mantener pantalla encendida"
            >
              {wakeLockActive ? <Eye size={16} /> : <EyeOff size={16} />}
              <span>Pantalla fija</span>
            </button>

            <button
              type="button"
              className={`hub-icon-pill ${nightMode ? 'is-on' : ''}`}
              onClick={() => setNightMode((prev) => !prev)}
              title="Modo noche para pared"
            >
              {nightMode ? <Sun size={16} /> : <Moon size={16} />}
              <span>{nightMode ? 'Día' : 'Noche'}</span>
            </button>

            <button
              type="button"
              className="hub-icon-pill"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings2 size={16} />
              <span>Configurar</span>
            </button>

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
        </header>

        {/* Bento Grid diseñado para iPad en pared */}
        <main className="hub-bento-grid">
          {/* 1. WIDGET DESTACADO: MiCloset en vivo */}
          <section className="hub-card hub-card-closet" aria-label="MiCloset en vivo">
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
          </section>

          {/* 2. LUCES COZYLIFE (Atajos de Apple) */}
          <section className="hub-card hub-card-lights" aria-label="Luces CozyLife">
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
          </section>

          {/* 3. BOCINA, AUDIO Y TEMPORIZADOR */}
          <section className="hub-card hub-card-audio" aria-label="Bocina y enfoque">
            <div className="hub-card-header">
              <div className="hub-card-title">
                <Volume2 size={18} />
                <h2>Bocina y Enfoque</h2>
              </div>
              <button
                type="button"
                className="hub-card-link-btn"
                onClick={() => setSettingsOpen(true)}
              >
                Atajos
              </button>
            </div>

            <div className="speaker-tiles-row">
              {speakerShortcuts.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  className={`shortcut-tile shortcut-tile-compact accent-${tile.accent}`}
                  onClick={() => handleRunShortcut(tile)}
                >
                  <span className="shortcut-tile-icon">
                    <Volume2 size={17} />
                  </span>
                  <div>
                    <strong>{tile.label}</strong>
                    <span>{tile.shortcutName || 'Configurar'}</span>
                  </div>
                </button>
              ))}
            </div>

            {/* Temporizador Pomodoro funcional */}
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
          </section>

          {/* 4. MONITOR / CÁMARA DEL CUARTO */}
          <section className="hub-card hub-card-camera" aria-label="Monitor de cámara">
            <div className="hub-card-header">
              <div className="hub-card-title">
                <Camera size={18} />
                <h2>{config.cameraName}</h2>
              </div>
              <div className="camera-header-actions">
                {config.cameraUrl && (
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

            {config.cameraUrl ? (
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
              </div>
            ) : localCamActive ? (
              <div className="camera-viewport">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="camera-video"
                />
                <button
                  type="button"
                  className="camera-stop-btn"
                  onClick={() => void toggleLocalCamera()}
                >
                  <VideoOff size={14} />
                  Detener vista espejo
                </button>
              </div>
            ) : (
              <div className="camera-empty-box">
                <Camera size={26} />
                <p>
                  Conecta una cámara IP (ESP32-CAM, Home Assistant / go2rtc) o usa la
                  cámara del iPad como espejo rápido para revisar tu outfit.
                </p>
                <div className="camera-empty-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void toggleLocalCamera()}
                  >
                    <Video size={15} />
                    Espejo rápido (iPad)
                  </button>
                  <button
                    type="button"
                    className="btn btn-subtle btn-sm"
                    onClick={() => setSettingsOpen(true)}
                  >
                    Agregar URL de cámara
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* 5. NOTAS Y TAREAS DEL CUARTO */}
          <section className="hub-card hub-card-tasks" aria-label="Notas del cuarto">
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
          </section>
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
