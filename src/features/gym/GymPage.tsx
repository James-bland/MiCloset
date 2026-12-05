import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Check,
  Copy,
  Dumbbell,
  Eye,
  EyeOff,
  Flame,
  Footprints,
  Link2,
  Pencil,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Timer,
  X,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../context/AuthContext';
import {
  FitnessSchemaMissingError,
  getOrCreateFitnessSettings,
  getSyncFitnessEndpointUrl,
  getTodayLocalIso,
  listRecentFitnessLogs,
  regenerateFitnessSyncToken,
  updateFitnessGoals,
  upsertManualFitnessLog,
} from '../../services/fitnessService';
import type { FitnessDailyLog, FitnessSettings } from '../../types/fitness';
import { ActivityRings } from './ActivityRings';
import './GymPage.css';

function buildLastSevenDays(todayIso: string): Array<{
  iso: string;
  weekdayShort: string;
  dayNum: number;
  isToday: boolean;
}> {
  const [y, m, d] = todayIso.split('-').map(Number);
  const base = new Date(y, m - 1, d);
  const formatter = new Intl.DateTimeFormat('es-MX', { weekday: 'short' });
  const days = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(base);
    dt.setDate(base.getDate() - offset);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(dt.getDate()).padStart(2, '0')}`;
    const rawDay = formatter.format(dt).replace('.', '');
    days.push({
      iso,
      weekdayShort: rawDay.charAt(0).toUpperCase() + rawDay.slice(1, 3),
      dayNum: dt.getDate(),
      isToday: offset === 0,
    });
  }

  return days;
}

function formatSyncTimestamp(iso: string): string {
  try {
    const dt = new Date(iso);
    return new Intl.DateTimeFormat('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short',
    }).format(dt);
  } catch {
    return iso;
  }
}

function formatDateHeading(iso: string, todayIso: string): string {
  if (iso === todayIso) return 'Hoy';
  try {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    }).format(dt);
  } catch {
    return iso;
  }
}

export function GymPage() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const todayIso = getTodayLocalIso();

  const [settings, setSettings] = useState<FitnessSettings | null>(null);
  const [logs, setLogs] = useState<FitnessDailyLog[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Panel de conexión Apple Fitness
  const [connectOpen, setConnectOpen] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [rotatingToken, setRotatingToken] = useState(false);

  // Modal de metas
  const [goalsModalOpen, setGoalsModalOpen] = useState(false);
  const [moveGoalInput, setMoveGoalInput] = useState('500');
  const [exerciseGoalInput, setExerciseGoalInput] = useState('30');
  const [standGoalInput, setStandGoalInput] = useState('12');
  const [stepsGoalInput, setStepsGoalInput] = useState('8000');
  const [savingGoals, setSavingGoals] = useState(false);

  // Modal de registro manual
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logDateInput, setLogDateInput] = useState(todayIso);
  const [logMoveInput, setLogMoveInput] = useState('0');
  const [logExerciseInput, setLogExerciseInput] = useState('0');
  const [logStandInput, setLogStandInput] = useState('0');
  const [logStepsInput, setLogStepsInput] = useState('0');
  const [logNotesInput, setLogNotesInput] = useState('');
  const [savingLog, setSavingLog] = useState(false);

  const loadFitnessData = useCallback(
    async (silent = false) => {
      if (!userId) return;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMessage(null);
      setSchemaMissing(false);

      try {
        const [loadedSettings, loadedLogs] = await Promise.all([
          getOrCreateFitnessSettings(userId),
          listRecentFitnessLogs(userId, 30),
        ]);
        setSettings(loadedSettings);
        setLogs(loadedLogs);
      } catch (err) {
        if (err instanceof FitnessSchemaMissingError) {
          setSchemaMissing(true);
        } else {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar la información de MiGym.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    void loadFitnessData(false);
  }, [loadFitnessData]);

  // Refrescar automáticamente al volver a la pestaña del iPad/iPhone
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadFitnessData(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [loadFitnessData]);

  const logsByDate = useMemo(() => {
    const map = new Map<string, FitnessDailyLog>();
    for (const row of logs) {
      map.set(row.log_date, row);
    }
    return map;
  }, [logs]);

  const lastSevenDays = useMemo(() => buildLastSevenDays(todayIso), [todayIso]);

  const activeLog = logsByDate.get(selectedDate) ?? null;

  const moveVal = activeLog?.move_kcal ?? 0;
  const exerciseVal = activeLog?.exercise_min ?? 0;
  const standVal = activeLog?.stand_hours ?? 0;
  const stepsVal = activeLog?.steps ?? 0;

  const moveGoal = settings?.move_goal ?? 500;
  const exerciseGoal = settings?.exercise_goal ?? 30;
  const standGoal = settings?.stand_goal ?? 12;
  const stepsGoal = settings?.steps_goal ?? 8000;

  const movePct = Math.round((moveVal / Math.max(1, moveGoal)) * 100);
  const exercisePct = Math.round((exerciseVal / Math.max(1, exerciseGoal)) * 100);
  const standPct = Math.round((standVal / Math.max(1, standGoal)) * 100);
  const stepsPct = Math.min(100, Math.round((stepsVal / Math.max(1, stepsGoal)) * 100));

  const closedTodayCount =
    (moveVal >= moveGoal ? 1 : 0) +
    (exerciseVal >= exerciseGoal ? 1 : 0) +
    (standVal >= standGoal ? 1 : 0);

  // Estadísticas semanales y racha real
  const stats = useMemo(() => {
    let closedRingsWeek = 0;
    let totalStepsWeek = 0;
    let daysWithSteps = 0;

    for (const day of lastSevenDays) {
      const log = logsByDate.get(day.iso);
      if (!log) continue;
      if (log.move_kcal >= moveGoal) closedRingsWeek += 1;
      if (log.exercise_min >= exerciseGoal) closedRingsWeek += 1;
      if (log.stand_hours >= standGoal) closedRingsWeek += 1;
      if (log.steps > 0) {
        totalStepsWeek += log.steps;
        daysWithSteps += 1;
      }
    }

    // Racha: días consecutivos (desde hoy o ayer) cerrando los 3 anillos
    let streak = 0;
    const [y, m, d] = todayIso.split('-').map(Number);
    const cursor = new Date(y, m - 1, d);
    for (let i = 0; i < 30; i += 1) {
      const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(cursor.getDate()).padStart(2, '0')}`;
      const log = logsByDate.get(iso);
      const allThreeClosed =
        !!log &&
        log.move_kcal >= moveGoal &&
        log.exercise_min >= exerciseGoal &&
        log.stand_hours >= standGoal;

      if (allThreeClosed) {
        streak += 1;
      } else if (i === 0) {
        // Si hoy todavía no termina el día, revisamos desde ayer
      } else {
        break;
      }
      cursor.setDate(cursor.getDate() - 1);
    }

    return {
      closedRingsWeek,
      avgStepsWeek: daysWithSteps > 0 ? Math.round(totalStepsWeek / daysWithSteps) : 0,
      streak,
    };
  }, [lastSevenDays, logsByDate, moveGoal, exerciseGoal, standGoal, todayIso]);

  const endpointUrl = getSyncFitnessEndpointUrl();

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      setErrorMessage('No se pudo copiar al portapapeles.');
    }
  };

  const openGoalsModal = () => {
    setMoveGoalInput(String(moveGoal));
    setExerciseGoalInput(String(exerciseGoal));
    setStandGoalInput(String(standGoal));
    setStepsGoalInput(String(stepsGoal));
    setGoalsModalOpen(true);
  };

  const handleSaveGoals = async (event: FormEvent) => {
    event.preventDefault();
    if (!userId) return;
    setSavingGoals(true);
    setErrorMessage(null);
    try {
      const updated = await updateFitnessGoals(userId, {
        move_goal: Number(moveGoalInput) || 500,
        exercise_goal: Number(exerciseGoalInput) || 30,
        stand_goal: Number(standGoalInput) || 12,
        steps_goal: Number(stepsGoalInput) || 8000,
      });
      setSettings(updated);
      setGoalsModalOpen(false);
      setFeedback('Metas diarias actualizadas.');
      window.setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudieron guardar las metas.'
      );
    } finally {
      setSavingGoals(false);
    }
  };

  const openManualLogModal = () => {
    setLogDateInput(selectedDate);
    setLogMoveInput(String(activeLog?.move_kcal ?? 0));
    setLogExerciseInput(String(activeLog?.exercise_min ?? 0));
    setLogStandInput(String(activeLog?.stand_hours ?? 0));
    setLogStepsInput(String(activeLog?.steps ?? 0));
    setLogNotesInput(activeLog?.workout_notes ?? '');
    setLogModalOpen(true);
  };

  const handleSaveManualLog = async (event: FormEvent) => {
    event.preventDefault();
    if (!userId) return;
    setSavingLog(true);
    setErrorMessage(null);
    try {
      await upsertManualFitnessLog(userId, {
        log_date: logDateInput || todayIso,
        move_kcal: Number(logMoveInput) || 0,
        exercise_min: Number(logExerciseInput) || 0,
        stand_hours: Number(logStandInput) || 0,
        steps: Number(logStepsInput) || 0,
        workout_notes: logNotesInput.trim() || null,
      });
      setSelectedDate(logDateInput || todayIso);
      setLogModalOpen(false);
      await loadFitnessData(true);
      setFeedback('Actividad guardada correctamente.');
      window.setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo guardar la actividad.'
      );
    } finally {
      setSavingLog(false);
    }
  };

  const handleRegenerateToken = async () => {
    if (!userId) return;
    const confirmed = window.confirm(
      'Si regeneras el token, tendrás que pegar el nuevo token en tu Atajo de Apple en el iPhone. ¿Continuar?'
    );
    if (!confirmed) return;

    setRotatingToken(true);
    try {
      const updated = await regenerateFitnessSyncToken(userId);
      setSettings(updated);
      setShowToken(true);
      setFeedback('Token secreto regenerado. Actualízalo en tu Atajo de iOS.');
      window.setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo regenerar el token.'
      );
    } finally {
      setRotatingToken(false);
    }
  };

  return (
    <div className="gym-page">
      <div className="gym-module-banner">
        <span className="gym-module-pill">
          <Dumbbell size={14} strokeWidth={2.2} />
          Módulo MiGym
        </span>
      </div>

      <PageHeader
        title="MiGym"
        subtitle="Tus círculos de actividad diaria sincronizados con Apple Fitness."
        actions={
          !schemaMissing && (
            <div className="gym-header-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void loadFitnessData(true)}
                disabled={refreshing}
              >
                <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
                <span>Actualizar</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={openGoalsModal}
              >
                <SlidersHorizontal size={15} />
                <span>Metas</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={openManualLogModal}
              >
                <Pencil size={15} />
                <span>Registrar</span>
              </button>
              <button
                type="button"
                className="btn btn-gym btn-sm"
                onClick={() => setConnectOpen((prev) => !prev)}
              >
                <Smartphone size={15} />
                <span>Conectar Apple Fitness</span>
              </button>
            </div>
          )
        }
      />

      {feedback && <div className="gym-banner gym-banner-ok">{feedback}</div>}
      {errorMessage && (
        <div className="gym-banner gym-banner-error">{errorMessage}</div>
      )}

      {loading ? (
        <div className="surface-card gym-loading-card">
          <RefreshCw size={24} className="spin gym-empty-icon" />
          <p>Cargando tus anillos de actividad…</p>
        </div>
      ) : schemaMissing ? (
        <section className="surface-card gym-setup-warning">
          <div className="gym-setup-warning-icon">
            <Link2 size={24} />
          </div>
          <h3>Falta activar las tablas de MiGym en Supabase</h3>
          <p>
            Ejecuta el script SQL{' '}
            <code>supabase/migrations/004_migym_fitness.sql</code> en el{' '}
            <strong>SQL Editor</strong> de tu proyecto en Supabase y después
            toca <strong>Reintentar</strong>.
          </p>
          <button
            type="button"
            className="btn btn-gym"
            onClick={() => void loadFitnessData(false)}
          >
            <RefreshCw size={15} />
            <span>Reintentar</span>
          </button>
        </section>
      ) : (
        <>
          {/* Panel desplegable para conectar Apple Fitness (Atajos de iOS) */}
          {connectOpen && settings && (
            <section className="surface-card gym-connect-card">
              <div className="gym-connect-head">
                <div>
                  <h3>
                    <Smartphone size={18} /> Conectar Apple Fitness desde iPhone
                    (Atajos)
                  </h3>
                  <p>
                    Copia estos dos datos en tu Atajo de Apple para enviar tus
                    anillos automáticamente desde Apple Salud a MiHub.
                  </p>
                </div>
                <button
                  type="button"
                  className="gym-icon-btn"
                  onClick={() => setConnectOpen(false)}
                  aria-label="Cerrar panel de conexión"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="gym-connect-grid">
                <div className="gym-credential-box">
                  <span className="gym-credential-label">
                    1. URL del servidor (POST)
                  </span>
                  <div className="gym-credential-row">
                    <code className="gym-code-value">{endpointUrl}</code>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void copyText('url', endpointUrl)}
                    >
                      {copiedField === 'url' ? (
                        <>
                          <Check size={14} /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy size={14} /> Copiar
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="gym-credential-box">
                  <span className="gym-credential-label">
                    2. Encabezado <code>x-sync-token</code> (secreto privado)
                  </span>
                  <div className="gym-credential-row">
                    <code className="gym-code-value">
                      {showToken
                        ? settings.sync_token
                        : '••••••••••••••••••••••••••••••••••••••••'}
                    </code>
                    <button
                      type="button"
                      className="gym-icon-btn"
                      onClick={() => setShowToken((prev) => !prev)}
                      aria-label={showToken ? 'Ocultar token' : 'Mostrar token'}
                    >
                      {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void copyText('token', settings.sync_token)}
                    >
                      {copiedField === 'token' ? (
                        <>
                          <Check size={14} /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy size={14} /> Copiar
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="gym-icon-btn"
                      onClick={() => void handleRegenerateToken()}
                      disabled={rotatingToken}
                      title="Regenerar token secreto"
                      aria-label="Regenerar token secreto"
                    >
                      <RotateCcw
                        size={15}
                        className={rotatingToken ? 'spin' : ''}
                      />
                    </button>
                  </div>
                </div>
              </div>

              <div className="gym-json-hint">
                <span>Campos del cuerpo JSON en el Atajo:</span>
                <code>
                  {`{ "move": <Energía activa>, "exercise": <Minutos de ejercicio>, "stand": <Horas de pie>, "steps": <Pasos> }`}
                </code>
              </div>
            </section>
          )}

          {/* Tarjeta principal: Anillos del día seleccionado */}
          <section className="surface-card gym-hero-card">
            <div className="gym-hero-top">
              <div>
                <span className="gym-day-eyebrow">
                  {formatDateHeading(selectedDate, todayIso)}
                </span>
                <h2 className="gym-hero-title">
                  {closedTodayCount === 3
                    ? '¡Cerraste los 3 círculos!'
                    : activeLog
                      ? `${closedTodayCount} de 3 círculos cerrados`
                      : 'Sin actividad registrada aún'}
                </h2>
              </div>

              <div className="gym-sync-pill">
                {activeLog ? (
                  <>
                    <span
                      className={`gym-sync-dot ${
                        activeLog.source === 'apple_shortcut' ? 'is-apple' : ''
                      }`}
                    />
                    <span>
                      {activeLog.source === 'apple_shortcut'
                        ? 'Apple Salud'
                        : 'Registro manual'}{' '}
                      · {formatSyncTimestamp(activeLog.synced_at)}
                    </span>
                  </>
                ) : (
                  <span>Esperando sincronización</span>
                )}
              </div>
            </div>

            <div className="gym-hero-body">
              <div className="gym-rings-stage">
                <ActivityRings
                  move={moveVal}
                  moveGoal={moveGoal}
                  exercise={exerciseVal}
                  exerciseGoal={exerciseGoal}
                  stand={standVal}
                  standGoal={standGoal}
                  size={212}
                  strokeWidth={19}
                />
                {selectedDate !== todayIso && (
                  <button
                    type="button"
                    className="btn btn-subtle btn-sm"
                    onClick={() => setSelectedDate(todayIso)}
                  >
                    Volver a Hoy
                  </button>
                )}
              </div>

              <div className="gym-metrics-col">
                <div className="gym-metric-row metric-move">
                  <div className="gym-metric-icon">
                    <Flame size={18} />
                  </div>
                  <div className="gym-metric-text">
                    <span className="gym-metric-name">Moverse</span>
                    <div className="gym-metric-values">
                      <strong>{moveVal.toLocaleString('es-MX')}</strong>
                      <span>
                        / {moveGoal.toLocaleString('es-MX')} kcal
                      </span>
                    </div>
                  </div>
                  <span className="gym-metric-pct">{movePct}%</span>
                </div>

                <div className="gym-metric-row metric-exercise">
                  <div className="gym-metric-icon">
                    <Timer size={18} />
                  </div>
                  <div className="gym-metric-text">
                    <span className="gym-metric-name">Ejercicio</span>
                    <div className="gym-metric-values">
                      <strong>{exerciseVal}</strong>
                      <span>/ {exerciseGoal} min</span>
                    </div>
                  </div>
                  <span className="gym-metric-pct">{exercisePct}%</span>
                </div>

                <div className="gym-metric-row metric-stand">
                  <div className="gym-metric-icon">
                    <Activity size={18} />
                  </div>
                  <div className="gym-metric-text">
                    <span className="gym-metric-name">Pararse</span>
                    <div className="gym-metric-values">
                      <strong>{standVal}</strong>
                      <span>/ {standGoal} h</span>
                    </div>
                  </div>
                  <span className="gym-metric-pct">{standPct}%</span>
                </div>

                {/* Barra de pasos */}
                <div className="gym-steps-box">
                  <div className="gym-steps-head">
                    <span className="gym-steps-label">
                      <Footprints size={15} /> Pasos del día
                    </span>
                    <span className="gym-steps-count">
                      <strong>{stepsVal.toLocaleString('es-MX')}</strong> /{' '}
                      {stepsGoal.toLocaleString('es-MX')}
                    </span>
                  </div>
                  <div className="gym-steps-bar">
                    <div
                      className="gym-steps-fill"
                      style={{ width: `${stepsPct}%` }}
                    />
                  </div>
                </div>

                {activeLog?.workout_notes && (
                  <div className="gym-notes-box">
                    <strong>Entrenamiento:</strong> {activeLog.workout_notes}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Tira de últimos 7 días con mini-anillos + KPIs reales */}
          <div className="gym-lower-grid">
            <section className="surface-card gym-week-card">
              <div className="gym-card-head">
                <h3>Últimos 7 días</h3>
                <span>Toca un día para ver su detalle</span>
              </div>

              <div className="gym-week-strip">
                {lastSevenDays.map((day) => {
                  const log = logsByDate.get(day.iso);
                  const isSelected = selectedDate === day.iso;
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      className={`gym-day-tile ${isSelected ? 'is-selected' : ''} ${
                        day.isToday ? 'is-today' : ''
                      }`}
                      onClick={() => setSelectedDate(day.iso)}
                    >
                      <span className="gym-day-label">{day.weekdayShort}</span>
                      <ActivityRings
                        move={log?.move_kcal ?? 0}
                        moveGoal={moveGoal}
                        exercise={log?.exercise_min ?? 0}
                        exerciseGoal={exerciseGoal}
                        stand={log?.stand_hours ?? 0}
                        standGoal={standGoal}
                        size={48}
                        strokeWidth={5}
                      />
                      <span className="gym-day-num">{day.dayNum}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="surface-card gym-kpis-card">
              <div className="gym-card-head">
                <h3>Resumen semanal</h3>
                <span>Basado en tus registros reales</span>
              </div>

              <div className="gym-kpi-list">
                <div className="gym-kpi-item">
                  <span className="gym-kpi-icon kpi-green">
                    <Award size={18} />
                  </span>
                  <div>
                    <strong>{stats.streak} días</strong>
                    <span>Racha cerrando los 3 círculos</span>
                  </div>
                </div>

                <div className="gym-kpi-item">
                  <span className="gym-kpi-icon kpi-red">
                    <Flame size={18} />
                  </span>
                  <div>
                    <strong>{stats.closedRingsWeek} / 21</strong>
                    <span>Círculos cerrados esta semana</span>
                  </div>
                </div>

                <div className="gym-kpi-item">
                  <span className="gym-kpi-icon kpi-blue">
                    <Footprints size={18} />
                  </span>
                  <div>
                    <strong>
                      {stats.avgStepsWeek.toLocaleString('es-MX')}
                    </strong>
                    <span>Promedio diario de pasos (7 días)</span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </>
      )}

      {/* Modal: Editar Metas Diarias */}
      {goalsModalOpen && (
        <div
          className="gym-modal-backdrop"
          onClick={() => setGoalsModalOpen(false)}
        >
          <div
            className="gym-modal-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Editar metas diarias"
          >
            <div className="gym-modal-head">
              <h3>Metas diarias de MiGym</h3>
              <button
                type="button"
                className="gym-icon-btn"
                onClick={() => setGoalsModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveGoals} className="gym-modal-form">
              <label className="gym-field">
                <span>Moverse (kcal activas)</span>
                <input
                  type="number"
                  min={50}
                  max={10000}
                  required
                  value={moveGoalInput}
                  onChange={(e) => setMoveGoalInput(e.target.value)}
                />
              </label>
              <label className="gym-field">
                <span>Ejercicio (minutos)</span>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  required
                  value={exerciseGoalInput}
                  onChange={(e) => setExerciseGoalInput(e.target.value)}
                />
              </label>
              <label className="gym-field">
                <span>Pararse (horas)</span>
                <input
                  type="number"
                  min={1}
                  max={24}
                  required
                  value={standGoalInput}
                  onChange={(e) => setStandGoalInput(e.target.value)}
                />
              </label>
              <label className="gym-field">
                <span>Meta diaria de pasos</span>
                <input
                  type="number"
                  min={500}
                  max={100000}
                  required
                  value={stepsGoalInput}
                  onChange={(e) => setStepsGoalInput(e.target.value)}
                />
              </label>
              <div className="gym-modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setGoalsModalOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-gym"
                  disabled={savingGoals}
                >
                  {savingGoals ? 'Guardando…' : 'Guardar metas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar actividad manual */}
      {logModalOpen && (
        <div
          className="gym-modal-backdrop"
          onClick={() => setLogModalOpen(false)}
        >
          <div
            className="gym-modal-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Registrar actividad diaria"
          >
            <div className="gym-modal-head">
              <h3>Registrar actividad diaria</h3>
              <button
                type="button"
                className="gym-icon-btn"
                onClick={() => setLogModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveManualLog} className="gym-modal-form">
              <label className="gym-field">
                <span>Fecha</span>
                <input
                  type="date"
                  required
                  value={logDateInput}
                  onChange={(e) => setLogDateInput(e.target.value)}
                />
              </label>
              <div className="gym-field-row">
                <label className="gym-field">
                  <span>Moverse (kcal)</span>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={logMoveInput}
                    onChange={(e) => setLogMoveInput(e.target.value)}
                  />
                </label>
                <label className="gym-field">
                  <span>Ejercicio (min)</span>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={logExerciseInput}
                    onChange={(e) => setLogExerciseInput(e.target.value)}
                  />
                </label>
              </div>
              <div className="gym-field-row">
                <label className="gym-field">
                  <span>Pararse (horas)</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={logStandInput}
                    onChange={(e) => setLogStandInput(e.target.value)}
                  />
                </label>
                <label className="gym-field">
                  <span>Pasos</span>
                  <input
                    type="number"
                    min={0}
                    max={200000}
                    value={logStepsInput}
                    onChange={(e) => setLogStepsInput(e.target.value)}
                  />
                </label>
              </div>
              <label className="gym-field">
                <span>Nota de entrenamiento (opcional)</span>
                <input
                  type="text"
                  maxLength={240}
                  placeholder="Ej. Tren superior 45 min + caminata"
                  value={logNotesInput}
                  onChange={(e) => setLogNotesInput(e.target.value)}
                />
              </label>
              <div className="gym-modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setLogModalOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-gym"
                  disabled={savingLog}
                >
                  {savingLog ? 'Guardando…' : 'Guardar actividad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
