import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Droplets,
  Edit3,
  Layers,
  Loader2,
  Plus,
  Shirt,
  Sparkles,
  Trash2,
  WashingMachine,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { Toast, type ToastMessage } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import {
  fetchUserGarments,
  updateGarmentCleanliness,
} from '../../services/closetService';
import { fetchUserOutfits } from '../../services/outfitService';
import {
  batchUpdateCleanliness,
  deleteUsageRecord,
  fetchLaundryRecords,
  fetchUsageRecords,
  registerUsage,
  updateUsageRecord,
  type EnrichedUsageRecord,
} from '../../services/usageService';
import { CLEANLINESS_LABELS } from '../../utils/constants';
import type {
  CleanlinessStatus,
  Garment,
  LaundryRecord,
  Outfit,
  UsageRecord,
} from '../../types/domain';
import { RegisterUsageModal } from './RegisterUsageModal';
import { EditUsageRecordModal } from './EditUsageRecordModal';
import './UsagePage.css';

type UsageTab = 'history' | 'laundry';

export function UsagePage() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';

  const [activeTab, setActiveTab] = useState<UsageTab>('history');
  const [laundryFilter, setLaundryFilter] = useState<CleanlinessStatus | 'all'>(
    'all'
  );

  const [garments, setGarments] = useState<Garment[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [usageRecords, setUsageRecords] = useState<EnrichedUsageRecord[]>([]);
  const [laundryRecords, setLaundryRecords] = useState<LaundryRecord[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<UsageRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyGarmentId, setBusyGarmentId] = useState<string | null>(null);
  const [busyBatch, setBusyBatch] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const loadAll = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [fetchedGarments, fetchedUsage, fetchedLaundry] = await Promise.all([
        fetchUserGarments(userId),
        fetchUsageRecords(userId),
        fetchLaundryRecords(userId),
      ]);
      const fetchedOutfits = await fetchUserOutfits(userId, fetchedGarments);
      setGarments(fetchedGarments);
      setOutfits(fetchedOutfits);
      setUsageRecords(fetchedUsage);
      setLaundryRecords(fetchedLaundry);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'No se pudieron cargar los registros.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const cleanGarments = useMemo(
    () => garments.filter((g) => g.cleanliness_status === 'clean'),
    [garments]
  );
  const dirtyGarments = useMemo(
    () => garments.filter((g) => g.cleanliness_status === 'dirty'),
    [garments]
  );
  const laundryGarments = useMemo(
    () => garments.filter((g) => g.cleanliness_status === 'laundry'),
    [garments]
  );

  const filteredLaundryGarments = useMemo(() => {
    if (laundryFilter === 'all') return garments;
    return garments.filter((g) => g.cleanliness_status === laundryFilter);
  }, [garments, laundryFilter]);

  const handleRegisterUsage = async (params: {
    outfit: Outfit | null;
    outfitName: string;
    garments: Garment[];
    usedAtIso: string;
    markGarmentsDirty: boolean;
    notes: string;
  }) => {
    if (!userId) return;
    await registerUsage(userId, params);
    await loadAll();
    showToast(
      'success',
      params.markGarmentsDirty
        ? `Uso de "${params.outfitName}" registrado y prendas marcadas como sucias.`
        : `Uso de "${params.outfitName}" registrado.`
    );
  };

  const handleEditRecord = async (
    record: UsageRecord,
    patch: { usedAtIso: string; notes: string }
  ) => {
    if (!userId) return;
    await updateUsageRecord(userId, record, patch);
    await loadAll();
    showToast('success', 'Registro de uso actualizado.');
  };

  const handleDeleteRecord = async (record: UsageRecord) => {
    if (!userId) return;
    try {
      await deleteUsageRecord(userId, record);
      setConfirmDeleteId(null);
      await loadAll();
      showToast('success', 'Registro eliminado y contadores recalculados.');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo eliminar el registro.'
      );
    }
  };

  const handleSingleStatusChange = async (
    garment: Garment,
    nextStatus: CleanlinessStatus
  ) => {
    if (!userId || garment.cleanliness_status === nextStatus) return;
    setBusyGarmentId(garment.id);
    try {
      await updateGarmentCleanliness(userId, garment, nextStatus);
      const [updatedGarments, updatedLaundry] = await Promise.all([
        fetchUserGarments(userId),
        fetchLaundryRecords(userId),
      ]);
      setGarments(updatedGarments);
      setLaundryRecords(updatedLaundry);
      showToast(
        'success',
        nextStatus === 'clean' && garment.cleanliness_status !== 'clean'
          ? `"${garment.name}" lavada y marcada como limpia.`
          : `"${garment.name}" → ${CLEANLINESS_LABELS[nextStatus]}.`
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo cambiar el estado.'
      );
    } finally {
      setBusyGarmentId(null);
    }
  };

  const handleBatchTransition = async (
    list: Garment[],
    nextStatus: CleanlinessStatus,
    successText: string
  ) => {
    if (!userId || list.length === 0) return;
    setBusyBatch(true);
    try {
      await batchUpdateCleanliness(userId, list, nextStatus);
      const [updatedGarments, updatedLaundry] = await Promise.all([
        fetchUserGarments(userId),
        fetchLaundryRecords(userId),
      ]);
      setGarments(updatedGarments);
      setLaundryRecords(updatedLaundry);
      showToast('success', successText);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error
          ? err.message
          : 'No se pudo completar la actualización.'
      );
    } finally {
      setBusyBatch(false);
    }
  };

  return (
    <div className="usage-page">
      <PageHeader
        eyebrow="Actividad y cuidado"
        title="Registro"
        subtitle="Registra cuándo utilizas tus outfits, corrige historial y lleva el control completo de lavados."
        actions={
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setRegisterModalOpen(true)}
          >
            <Plus size={16} />
            Registrar uso
          </button>
        }
      />

      <div className="usage-tabs-bar">
        <SegmentedControl
          ariaLabel="Sección de registro"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'history', label: `Historial de uso (${usageRecords.length})` },
            { value: 'laundry', label: 'Control de limpieza' },
          ]}
        />
      </div>

      {isLoading ? (
        <LoadingSkeleton lines={5} />
      ) : loadError ? (
        <EmptyState
          icon={<CalendarCheck2 size={24} />}
          title="No se pudo cargar el registro"
          description={loadError}
          action={
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void loadAll()}
            >
              Reintentar
            </button>
          }
        />
      ) : activeTab === 'history' ? (
        usageRecords.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck2 size={24} />}
            title="Aún no hay usos registrados"
            description={
              outfits.length === 0
                ? 'Crea un outfit primero para registrar tus usos diarios y llevar estadísticas reales.'
                : 'Presiona «Registrar uso» cuando utilices un outfit para actualizar contadores e historial automáticamente.'
            }
            action={
              outfits.length === 0 ? (
                <Link to="/outfits" className="btn btn-primary btn-sm">
                  <Layers size={15} />
                  Ir a Outfits
                </Link>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setRegisterModalOpen(true)}
                >
                  <Plus size={15} />
                  Registrar mi primer uso
                </button>
              )
            }
          />
        ) : (
          <section className="usage-timeline" aria-label="Historial cronológico de uso">
            {usageRecords.map((rec) => {
              const formattedDate = new Date(rec.used_at).toLocaleDateString(
                'es-MX',
                {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                }
              );
              const formattedTime = new Date(rec.used_at).toLocaleTimeString(
                'es-MX',
                {
                  hour: '2-digit',
                  minute: '2-digit',
                }
              );
              const isConfirming = confirmDeleteId === rec.id;

              return (
                <article key={rec.id} className="usage-record-card surface-card">
                  <div className="usage-record-header">
                    <div>
                      <h3>{rec.outfit_name_snapshot}</h3>
                      <div className="usage-record-date">
                        <Clock size={13} />
                        <span>
                          {formattedDate} · {formattedTime}
                        </span>
                      </div>
                    </div>

                    <div className="usage-record-actions">
                      {rec.marked_dirty && (
                        <span className="usage-dirty-badge">
                          <Droplets size={12} />
                          Marcadas sucias
                        </span>
                      )}
                      <button
                        type="button"
                        className="icon-action-btn"
                        aria-label="Corregir registro"
                        title="Corregir fecha o notas"
                        onClick={() => setEditingRecord(rec)}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-action-btn icon-action-danger"
                        aria-label="Eliminar registro"
                        title="Eliminar registro"
                        onClick={() =>
                          setConfirmDeleteId(isConfirming ? null : rec.id)
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {rec.notes && <p className="usage-record-notes">{rec.notes}</p>}

                  {rec.garments_snapshot.length > 0 && (
                    <div className="usage-garments-preview">
                      {rec.garments_snapshot.map((g, idx) => {
                        const thumbUrl = rec.signed_thumbnails?.[g.image_path];
                        return (
                          <span
                            key={`${rec.id}-${g.id}-${idx}`}
                            className="usage-garment-pill"
                          >
                            {thumbUrl ? (
                              <img src={thumbUrl} alt={g.name} />
                            ) : (
                              <Shirt size={13} />
                            )}
                            <span>{g.name}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {isConfirming && (
                    <div className="inline-delete-confirm">
                      <span>
                        ¿Eliminar este registro? Se recalcularán los usos del outfit
                        y de cada prenda.
                      </span>
                      <div className="inline-delete-btns">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => void handleDeleteRecord(rec)}
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )
      ) : (
        <div className="laundry-panel">
          {/* Resumen de limpieza */}
          <section className="laundry-status-grid" aria-label="Estados de limpieza">
            <StatCard
              label="Limpias"
              value={cleanGarments.length}
              icon={<CheckCircle2 size={18} />}
              tone="clean"
              hint="Disponibles para el generador"
            />
            <StatCard
              label="Sucias"
              value={dirtyGarments.length}
              icon={<Droplets size={18} />}
              tone="dirty"
              hint="Excluidas de recomendaciones"
            />
            <StatCard
              label="En lavandería"
              value={laundryGarments.length}
              icon={<WashingMachine size={18} />}
              tone="laundry"
              hint="En proceso de lavado"
            />
          </section>

          {/* Acciones rápidas de lavandería */}
          {(dirtyGarments.length > 0 || laundryGarments.length > 0) && (
            <div className="laundry-batch-bar surface-card">
              <div className="laundry-batch-copy">
                <Sparkles size={16} />
                <span>Acciones rápidas de lavado</span>
              </div>
              <div className="laundry-batch-actions">
                {dirtyGarments.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busyBatch}
                    onClick={() =>
                      void handleBatchTransition(
                        dirtyGarments,
                        'laundry',
                        `${dirtyGarments.length} prendas enviadas a lavandería.`
                      )
                    }
                  >
                    <WashingMachine size={15} />
                    Enviar {dirtyGarments.length} sucias a lavandería
                  </button>
                )}
                {laundryGarments.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busyBatch}
                    onClick={() =>
                      void handleBatchTransition(
                        laundryGarments,
                        'clean',
                        `${laundryGarments.length} prendas lavadas y marcadas como limpias.`
                      )
                    }
                  >
                    <CheckCircle2 size={15} />
                    Marcar {laundryGarments.length} de lavandería como limpias
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Tablero interactivo de prendas */}
          <section className="laundry-board surface-card">
            <div className="laundry-board-header">
              <h2>Estado de tus prendas</h2>
              <div className="filter-chips-row">
                {(
                  [
                    ['all', `Todas (${garments.length})`],
                    ['dirty', `Sucias (${dirtyGarments.length})`],
                    ['laundry', `Lavandería (${laundryGarments.length})`],
                    ['clean', `Limpias (${cleanGarments.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`filter-chip ${laundryFilter === key ? 'is-active' : ''}`}
                    onClick={() => setLaundryFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {garments.length === 0 ? (
              <EmptyState
                compact
                icon={<Shirt size={22} />}
                title="No tienes prendas registradas"
                description="Agrega prendas en Mi clóset para gestionar su limpieza y lavados."
              />
            ) : filteredLaundryGarments.length === 0 ? (
              <p className="laundry-empty-filter">
                No hay prendas en este estado actualmente.
              </p>
            ) : (
              <ul className="laundry-garments-list">
                {filteredLaundryGarments.map((g) => {
                  const isBusy = busyGarmentId === g.id;
                  return (
                    <li key={g.id} className="laundry-garment-row">
                      <div className="laundry-garment-main">
                        <div className="laundry-thumb">
                          {g.image_url ? (
                            <img src={g.image_url} alt={g.name} loading="lazy" />
                          ) : (
                            <Shirt size={16} />
                          )}
                        </div>
                        <div className="laundry-garment-copy">
                          <strong>{g.name}</strong>
                          <span>
                            {g.subcategory} · {g.wash_count}{' '}
                            {g.wash_count === 1 ? 'lavado' : 'lavados'}
                          </span>
                        </div>
                      </div>

                      <div className="laundry-state-pills">
                        {(['clean', 'dirty', 'laundry'] as CleanlinessStatus[]).map(
                          (st) => {
                            const active = g.cleanliness_status === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                disabled={isBusy}
                                className={`mini-state-btn state-${st} ${
                                  active ? 'is-active' : ''
                                }`}
                                onClick={() => void handleSingleStatusChange(g, st)}
                              >
                                {isBusy && active ? (
                                  <Loader2 size={12} className="spin" />
                                ) : null}
                                {CLEANLINESS_LABELS[st]}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Historial permanente de lavados y cambios */}
          <section className="laundry-history-card surface-card">
            <h2>Historial de lavados y limpieza ({laundryRecords.length})</h2>
            {laundryRecords.length === 0 ? (
              <p className="laundry-empty-filter">
                Cada cambio de estado y cada lavado completado se registrará aquí
                con fecha y hora sin sobrescribir registros anteriores.
              </p>
            ) : (
              <ul className="laundry-history-list">
                {laundryRecords.slice(0, 30).map((rec) => {
                  const wasWashed =
                    rec.previous_status !== 'clean' && rec.new_status === 'clean';
                  return (
                    <li key={rec.id} className="laundry-history-item">
                      <div className="laundry-history-main">
                        <strong>{rec.garment_name_snapshot}</strong>
                        <span className="laundry-transition">
                          {CLEANLINESS_LABELS[rec.previous_status]}
                          <ArrowRight size={12} />
                          <span className={`transition-target target-${rec.new_status}`}>
                            {CLEANLINESS_LABELS[rec.new_status]}
                          </span>
                          {wasWashed && (
                            <span className="washed-chip">Lavado completado</span>
                          )}
                        </span>
                      </div>
                      <time className="laundry-history-time">
                        {new Date(rec.washed_at).toLocaleString('es-MX', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </time>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Modales */}
      <RegisterUsageModal
        open={registerModalOpen}
        outfits={outfits}
        onClose={() => setRegisterModalOpen(false)}
        onConfirm={handleRegisterUsage}
      />

      <EditUsageRecordModal
        record={editingRecord}
        onClose={() => setEditingRecord(null)}
        onSave={handleEditRecord}
      />

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
