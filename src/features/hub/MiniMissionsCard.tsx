import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Dumbbell,
  Film,
  Home,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Star,
  Timer,
  Trash2,
} from 'lucide-react';
import {
  clearCompletedMissions,
  createHubMission,
  deleteHubMission,
  HubSchemaMissingError,
  listHubMissions,
  setHubMissionFocus,
  toggleHubMissionCompleted,
  type HubMission,
  type MissionCategory,
} from '../../services/missionService';
import './MiniMissionsCard.css';

interface MiniMissionsCardProps {
  userId: string;
  onNotify?: (type: 'success' | 'error', text: string) => void;
}

const CATEGORY_META: Record<
  MissionCategory,
  { label: string; colorClass: string; icon: typeof Home }
> = {
  cuarto: { label: 'Cuarto', colorClass: 'cat-cuarto', icon: Home },
  gym: { label: 'Gym', colorClass: 'cat-gym', icon: Dumbbell },
  redes: { label: 'Redes', colorClass: 'cat-redes', icon: Film },
  general: { label: 'General', colorClass: 'cat-general', icon: Sparkles },
};

const QUICK_IDEAS: Array<{
  title: string;
  category: MissionCategory;
  duration_min: number;
}> = [
  { title: 'Ordenar 1 sola zona del cuarto', category: 'cuarto', duration_min: 20 },
  { title: 'Grabar 5 clips cortos del avance', category: 'redes', duration_min: 10 },
  { title: 'Editar 1 Reel (tope 15 min)', category: 'redes', duration_min: 15 },
  { title: 'Entrenar hoy y cerrar mis anillos', category: 'gym', duration_min: 30 },
];

const DURATION_OPTIONS = [10, 15, 20, 30] as const;

function playMissionCompleteChime() {
  try {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(784, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.72);
  } catch {
    // Ignorar si el navegador bloquea audio
  }
}

export function MiniMissionsCard({ userId, onNotify }: MiniMissionsCardProps) {
  const [missions, setMissions] = useState<HubMission[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);

  // Filtro y formulario
  const [filter, setFilter] = useState<MissionCategory | 'all'>('all');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MissionCategory>('cuarto');
  const [durationMin, setDurationMin] = useState<number>(15);
  const [submitting, setSubmitting] = useState(false);

  // Temporizador enfocado en la misión principal
  const [activeTimerMissionId, setActiveTimerMissionId] = useState<string | null>(
    null
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(15 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const loadMissions = useCallback(
    async (silent = false) => {
      if (!userId) return;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setSchemaMissing(false);
      try {
        const list = await listHubMissions(userId);
        setMissions(list);
      } catch (err) {
        if (err instanceof HubSchemaMissingError) {
          setSchemaMissing(true);
        } else {
          onNotify?.(
            'error',
            err instanceof Error
              ? err.message
              : 'No se pudieron cargar tus mini misiones.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId, onNotify]
  );

  useEffect(() => {
    void loadMissions(false);
  }, [loadMissions]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadMissions(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [loadMissions]);

  // Misión principal de hoy (la marcada con estrella, o la primera pendiente)
  const focusMission = useMemo(() => {
    const pending = missions.filter((m) => !m.completed);
    return pending.find((m) => m.is_focus) ?? pending[0] ?? null;
  }, [missions]);

  // Sincronizar reloj cuando cambia la misión destacada (si el timer no está corriendo)
  useEffect(() => {
    if (!focusMission) {
      setTimerRunning(false);
      setActiveTimerMissionId(null);
      return;
    }
    if (activeTimerMissionId !== focusMission.id && !timerRunning) {
      setActiveTimerMissionId(focusMission.id);
      setSecondsLeft(focusMission.duration_min * 60);
    }
  }, [focusMission, activeTimerMissionId, timerRunning]);

  // Tick de 1 segundo solo cuando el timer está activo
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playMissionCompleteChime();
          onNotify?.(
            'success',
            '¡Tiempo cumplido! Gran avance — márcala como completada.'
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, onNotify]);

  const handleCreate = async (
    customInput?: {
      title: string;
      category: MissionCategory;
      duration_min: number;
    }
  ) => {
    if (!userId) return;
    const nextTitle = (customInput?.title ?? title).trim();
    if (!nextTitle) return;

    setSubmitting(true);
    try {
      const hasAnyPending = missions.some((m) => !m.completed);
      const created = await createHubMission(userId, {
        title: nextTitle,
        category: customInput?.category ?? category,
        duration_min: customInput?.duration_min ?? durationMin,
        is_focus: !hasAnyPending,
      });
      setMissions((prev) => [created, ...prev]);
      if (!customInput) setTitle('');
    } catch (err) {
      if (err instanceof HubSchemaMissingError) {
        setSchemaMissing(true);
      } else {
        onNotify?.(
          'error',
          err instanceof Error ? err.message : 'No se pudo agregar la mini tarea.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleCreate();
  };

  const handleToggleDone = async (mission: HubMission) => {
    const nextDone = !mission.completed;
    setMissions((prev) =>
      prev.map((m) =>
        m.id === mission.id
          ? { ...m, completed: nextDone, is_focus: nextDone ? false : m.is_focus }
          : m
      )
    );
    if (nextDone && activeTimerMissionId === mission.id) {
      setTimerRunning(false);
    }
    try {
      await toggleHubMissionCompleted(userId, mission.id, nextDone);
      if (nextDone) {
        onNotify?.('success', '¡Mini misión completada!');
      }
    } catch {
      void loadMissions(true);
    }
  };

  const handleSetFocus = async (mission: HubMission) => {
    if (mission.completed) return;
    const nextFocus = !mission.is_focus;
    setMissions((prev) =>
      prev.map((m) => ({
        ...m,
        is_focus: m.id === mission.id ? nextFocus : false,
      }))
    );
    if (nextFocus) {
      setTimerRunning(false);
      setActiveTimerMissionId(mission.id);
      setSecondsLeft(mission.duration_min * 60);
    }
    try {
      await setHubMissionFocus(userId, mission.id, nextFocus);
    } catch {
      void loadMissions(true);
    }
  };

  const handleDelete = async (missionId: string) => {
    setMissions((prev) => prev.filter((m) => m.id !== missionId));
    if (activeTimerMissionId === missionId) {
      setTimerRunning(false);
      setActiveTimerMissionId(null);
    }
    try {
      await deleteHubMission(userId, missionId);
    } catch {
      void loadMissions(true);
    }
  };

  const handleClearCompleted = async () => {
    setMissions((prev) => prev.filter((m) => !m.completed));
    try {
      await clearCompletedMissions(userId);
      onNotify?.('success', 'Misiones completadas limpiadas.');
    } catch {
      void loadMissions(true);
    }
  };

  const totalCount = missions.length;
  const completedCount = missions.filter((m) => m.completed).length;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const visibleMissions = useMemo(() => {
    const base =
      filter === 'all'
        ? missions
        : missions.filter((m) => m.category === filter);
    return [...base].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.is_focus !== b.is_focus) return a.is_focus ? -1 : 1;
      return b.created_at.localeCompare(a.created_at);
    });
  }, [missions, filter]);

  const minsStr = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secsStr = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="missions-widget">
      <div className="hub-card-header">
        <div className="hub-card-title">
          <CheckCircle2 size={18} />
          <h2>Mini Misiones de Hoy</h2>
        </div>

        <div className="missions-header-right">
          {totalCount > 0 && (
            <span className="missions-progress-badge">
              {completedCount}/{totalCount}
            </span>
          )}
          <button
            type="button"
            className="hub-mini-icon-btn"
            aria-label="Sincronizar mini misiones"
            onClick={() => void loadMissions(true)}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {schemaMissing ? (
        <div className="missions-setup-box">
          <p>
            Ejecuta <code>supabase/migrations/005_hub_sync_and_missions.sql</code>{' '}
            en Supabase SQL Editor para activar tus Mini Misiones sincronizadas
            entre compu, iPhone e iPad.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void loadMissions(false)}
          >
            Reintentar
          </button>
        </div>
      ) : (
        <>
          {totalCount > 0 && (
            <div className="missions-progress-bar" aria-label={`Avance ${progressPct}%`}>
              <div
                className="missions-progress-fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          {/* Tarjeta destacada: 1 sola Misión Principal + Temporizador de 10-30 min */}
          {focusMission && (
            <div className="mission-focus-card">
              <div className="mission-focus-top">
                <span className="mission-focus-eyebrow">
                  <Star size={12} fill="currentColor" /> Misión principal
                </span>
                <span
                  className={`mission-cat-pill ${
                    CATEGORY_META[focusMission.category].colorClass
                  }`}
                >
                  {CATEGORY_META[focusMission.category].label} ·{' '}
                  {focusMission.duration_min} min
                </span>
              </div>

              <div className="mission-focus-body">
                <p className="mission-focus-title">{focusMission.title}</p>

                <div className="mission-focus-timer">
                  <span className="mission-timer-readout">
                    <Timer size={14} />
                    {minsStr}:{secsStr}
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      if (activeTimerMissionId !== focusMission.id) {
                        setActiveTimerMissionId(focusMission.id);
                        setSecondsLeft(focusMission.duration_min * 60);
                      }
                      setTimerRunning((prev) => !prev);
                    }}
                  >
                    {timerRunning ? <Pause size={13} /> : <Play size={13} />}
                    {timerRunning ? 'Pausar' : 'Iniciar'}
                  </button>
                  <button
                    type="button"
                    className="hub-mini-icon-btn"
                    title="Reiniciar temporizador"
                    aria-label="Reiniciar temporizador"
                    onClick={() => {
                      setTimerRunning(false);
                      setSecondsLeft(focusMission.duration_min * 60);
                    }}
                  >
                    <RotateCcw size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-gym btn-sm"
                    onClick={() => void handleToggleDone(focusMission)}
                  >
                    <Check size={14} />
                    ¡Hecho!
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Formulario rápido (fácil de escribir desde compu, iPhone o iPad) */}
          <form className="mission-create-form" onSubmit={handleSubmit}>
            <div className="mission-input-row">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nueva mini tarea (ej. Ordenar escritorio, grabar 5 clips...)"
                maxLength={120}
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={submitting || !title.trim()}
                aria-label="Agregar mini misión"
              >
                <Plus size={16} />
                <span>Agregar</span>
              </button>
            </div>

            <div className="mission-meta-pickers">
              <div className="mission-cat-chips" role="group" aria-label="Área">
                {(Object.keys(CATEGORY_META) as MissionCategory[]).map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const Icon = meta.icon;
                  return (
                    <button
                      key={cat}
                      type="button"
                      className={`mission-chip ${meta.colorClass} ${
                        category === cat ? 'is-selected' : ''
                      }`}
                      onClick={() => setCategory(cat)}
                    >
                      <Icon size={12} />
                      {meta.label}
                    </button>
                  );
                })}
              </div>

              <div
                className="mission-duration-chips"
                role="group"
                aria-label="Duración estimada"
              >
                {DURATION_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    className={`mission-dur-btn ${
                      durationMin === mins ? 'is-selected' : ''
                    }`}
                    onClick={() => setDurationMin(mins)}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>
          </form>

          {/* Filtros de lista */}
          {missions.length > 0 && (
            <div className="mission-filter-row">
              <div className="mission-filter-tabs">
                <button
                  type="button"
                  className={`mission-filter-btn ${
                    filter === 'all' ? 'is-active' : ''
                  }`}
                  onClick={() => setFilter('all')}
                >
                  Todas ({missions.length})
                </button>
                {(Object.keys(CATEGORY_META) as MissionCategory[]).map((cat) => {
                  const count = missions.filter((m) => m.category === cat).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={cat}
                      type="button"
                      className={`mission-filter-btn ${
                        filter === cat ? 'is-active' : ''
                      }`}
                      onClick={() => setFilter(cat)}
                    >
                      {CATEGORY_META[cat].label} ({count})
                    </button>
                  );
                })}
              </div>

              {completedCount > 0 && (
                <button
                  type="button"
                  className="hub-card-link-btn"
                  onClick={() => void handleClearCompleted()}
                >
                  Limpiar hechas
                </button>
              )}
            </div>
          )}

          {/* Lista o ideas opcionales de 1 toque si está vacía */}
          {loading ? (
            <p className="hub-tasks-empty">Cargando tus mini misiones…</p>
          ) : visibleMissions.length === 0 ? (
            <div className="missions-empty-state">
              <p className="hub-tasks-empty">
                {missions.length === 0
                  ? 'Divide tus metas en mini tareas de 10–30 min. Puedes escribir una arriba o agregar una sugerencia:'
                  : 'No hay mini misiones en esta categoría.'}
              </p>
              {missions.length === 0 && (
                <div className="missions-quick-ideas">
                  {QUICK_IDEAS.map((idea) => (
                    <button
                      key={idea.title}
                      type="button"
                      className="mission-idea-btn"
                      disabled={submitting}
                      onClick={() => void handleCreate(idea)}
                    >
                      <Plus size={13} />
                      <span>{idea.title}</span>
                      <small>{idea.duration_min}m</small>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <ul className="missions-list">
              {visibleMissions.map((mission) => {
                const meta = CATEGORY_META[mission.category];
                return (
                  <li
                    key={mission.id}
                    className={`mission-row ${mission.completed ? 'is-done' : ''} ${
                      mission.is_focus && !mission.completed ? 'is-focus' : ''
                    }`}
                  >
                    <button
                      type="button"
                      className="hub-task-check"
                      aria-label={
                        mission.completed
                          ? 'Marcar como pendiente'
                          : 'Marcar como completada'
                      }
                      onClick={() => void handleToggleDone(mission)}
                    >
                      {mission.completed && <Check size={13} strokeWidth={3} />}
                    </button>

                    <div className="mission-row-content">
                      <span className="mission-row-title">{mission.title}</span>
                      <div className="mission-row-meta">
                        <span className={`mission-cat-pill ${meta.colorClass}`}>
                          {meta.label}
                        </span>
                        <span className="mission-row-dur">
                          {mission.duration_min} min
                        </span>
                      </div>
                    </div>

                    {!mission.completed && (
                      <button
                        type="button"
                        className={`mission-star-btn ${
                          mission.is_focus ? 'is-active' : ''
                        }`}
                        title={
                          mission.is_focus
                            ? 'Quitar de misión principal'
                            : 'Fijar como misión principal'
                        }
                        aria-label="Fijar como misión principal"
                        onClick={() => void handleSetFocus(mission)}
                      >
                        <Star
                          size={14}
                          fill={mission.is_focus ? 'currentColor' : 'none'}
                        />
                      </button>
                    )}

                    <button
                      type="button"
                      className="hub-task-del"
                      aria-label="Eliminar mini tarea"
                      onClick={() => void handleDelete(mission.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
