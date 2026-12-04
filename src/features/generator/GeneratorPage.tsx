import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  BookmarkCheck,
  CalendarCheck2,
  CheckCircle2,
  CloudRain,
  CloudSun,
  Heart,
  Loader2,
  RefreshCw,
  RotateCcw,
  Shirt,
  Snowflake,
  Sparkles,
  Sun,
  ThumbsDown,
  WashingMachine,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { Toast, type ToastMessage } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import { fetchUserGarments } from '../../services/closetService';
import {
  createOutfit,
  fetchUserOutfits,
  toggleOutfitFavorite,
} from '../../services/outfitService';
import { fetchUsageRecords, registerUsage } from '../../services/usageService';
import {
  GARMENT_COLORS,
  GENERATOR_OCCASIONS,
  GENERATOR_SCORE_WEIGHTS,
  WEATHER_CONDITIONS,
} from '../../utils/constants';
import type {
  Garment,
  GeneratorOccasion,
  Outfit,
  OutfitItemView,
  OutfitRecommendation,
  UsageRecord,
  WeatherCondition,
} from '../../types/domain';
import { OutfitCollage } from '../outfits/OutfitCollage';
import { RegisterUsageModal } from '../usage/RegisterUsageModal';
import {
  generateOutfitRecommendations,
  occasionToOutfitCategory,
} from './outfitEngine';
import './GeneratorPage.css';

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

export function GeneratorPage() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';

  const [garments, setGarments] = useState<Garment[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [usageRecords, setUsageRecords] = useState<UsageRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Parámetros del generador
  const [occasion, setOccasion] = useState<GeneratorOccasion>('casual');
  const [weather, setWeather] = useState<WeatherCondition>('templado');
  const [activeIndex, setActiveIndex] = useState(0);
  const [rejectedIds, setRejectedIds] = useState<Set<string>>(() => new Set());

  // Acciones en progreso / modales
  const [busyAction, setBusyAction] = useState<'save' | 'favorite' | null>(null);
  const [usageTarget, setUsageTarget] = useState<OutfitRecommendation | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const loadData = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [fetchedGarments, fetchedUsage] = await Promise.all([
        fetchUserGarments(userId),
        fetchUsageRecords(userId),
      ]);
      const fetchedOutfits = await fetchUserOutfits(userId, fetchedGarments);
      setGarments(fetchedGarments);
      setOutfits(fetchedOutfits);
      setUsageRecords(fetchedUsage);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar tu clóset para generar combinaciones.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Al cambiar ocasión o clima, reiniciar índice activo
  useEffect(() => {
    setActiveIndex(0);
  }, [occasion, weather]);

  const result = useMemo(
    () =>
      generateOutfitRecommendations({
        garments,
        outfits,
        usageRecords,
        occasion,
        weather,
        rejectedIds,
        limit: 5,
      }),
    [garments, outfits, usageRecords, occasion, weather, rejectedIds]
  );

  const recommendations = result.recommendations;
  const safeIndex =
    recommendations.length > 0
      ? Math.min(activeIndex, recommendations.length - 1)
      : 0;
  const activeRec: OutfitRecommendation | null =
    recommendations[safeIndex] ?? null;

  const matchedSavedOutfit = activeRec?.existingOutfitId
    ? outfits.find((o) => o.id === activeRec.existingOutfitId) ?? null
    : null;

  const ensureUniqueOutfitName = (baseName: string): string => {
    let candidate = baseName.trim();
    let n = 2;
    while (
      outfits.some(
        (o) => o.name.trim().toLowerCase() === candidate.toLowerCase()
      )
    ) {
      candidate = `${baseName.trim()} #${n}`;
      n += 1;
    }
    return candidate;
  };

  const handleSaveRecommendation = async (
    rec: OutfitRecommendation
  ): Promise<Outfit | null> => {
    if (!userId) return null;
    if (rec.existingOutfitId) {
      return outfits.find((o) => o.id === rec.existingOutfitId) ?? null;
    }

    setBusyAction('save');
    try {
      const created = await createOutfit(userId, {
        name: ensureUniqueOutfitName(rec.suggestedName),
        category: occasionToOutfitCategory(occasion),
        description: rec.reasons.slice(0, 2).join('. '),
        selectedGarments: rec.garments,
      });
      setOutfits((prev) => [created, ...prev]);
      showToast('success', `Outfit guardado como "${created.name}".`);
      return created;
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo guardar el outfit.'
      );
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleFavoriteRecommendation = async (rec: OutfitRecommendation) => {
    if (!userId) return;
    setBusyAction('favorite');
    try {
      let targetOutfit = rec.existingOutfitId
        ? outfits.find((o) => o.id === rec.existingOutfitId) ?? null
        : null;

      if (!targetOutfit) {
        targetOutfit = await createOutfit(userId, {
          name: ensureUniqueOutfitName(rec.suggestedName),
          category: occasionToOutfitCategory(occasion),
          description: rec.reasons.slice(0, 2).join('. '),
          selectedGarments: rec.garments,
        });
        setOutfits((prev) => [targetOutfit!, ...prev]);
      }

      const nextFav = await toggleOutfitFavorite(
        userId,
        targetOutfit.id,
        Boolean(targetOutfit.is_favorite)
      );

      setOutfits((prev) =>
        prev.map((o) =>
          o.id === targetOutfit!.id ? { ...o, is_favorite: nextFav } : o
        )
      );

      showToast(
        'success',
        nextFav
          ? `"${targetOutfit.name}" guardado en favoritos.`
          : `"${targetOutfit.name}" quitado de favoritos.`
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar favoritos.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRejectRecommendation = (rec: OutfitRecommendation) => {
    setRejectedIds((prev) => {
      const next = new Set(prev);
      next.add(rec.id);
      return next;
    });
    showToast(
      'success',
      'Recomendación descartada. Mostrando la siguiente mejor opción.'
    );
  };

  const handleNextRecommendation = () => {
    if (recommendations.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % recommendations.length);
  };

  return (
    <div className="generator-page">
      <PageHeader
        eyebrow="Motor basado en reglas · V1.0"
        title="¿Qué me pongo hoy?"
        subtitle="Genera hasta 5 combinaciones inteligentes usando únicamente tus prendas limpias."
      />

      {/* Panel interactivo de parámetros */}
      <section
        className="generator-controls surface-card"
        aria-label="Parámetros de recomendación"
      >
        <div className="control-group">
          <div className="control-header">
            <h2>1. Ocasión</h2>
            <span className="weight-badge">
              Peso {GENERATOR_SCORE_WEIGHTS.occasion}%
            </span>
          </div>
          <div
            className="occasion-grid"
            role="radiogroup"
            aria-label="Seleccionar ocasión"
          >
            {GENERATOR_OCCASIONS.map((item) => (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={occasion === item.value}
                className={`choice-pill ${
                  occasion === item.value ? 'is-selected' : ''
                }`}
                onClick={() => setOccasion(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <div className="control-header">
            <h2>2. Clima</h2>
            <span className="weight-badge">
              Peso {GENERATOR_SCORE_WEIGHTS.weather}%
            </span>
          </div>
          <div
            className="weather-grid"
            role="radiogroup"
            aria-label="Seleccionar clima"
          >
            {WEATHER_CONDITIONS.map((item) => {
              const Icon = WEATHER_ICONS[item.value];
              const isSelected = weather === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`weather-card ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setWeather(item.value)}
                >
                  <span className="weather-card-icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={1.85} />
                  </span>
                  <strong>{item.label}</strong>
                  <span>{item.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Estado real de disponibilidad del clóset */}
        {!isLoading && (
          <div className="availability-bar">
            <span className="avail-pill avail-clean">
              <CheckCircle2 size={14} />
              {result.cleanStats.totalClean} prendas limpias disponibles
            </span>
            {result.cleanStats.excludedCount > 0 && (
              <span className="avail-pill avail-excluded">
                <WashingMachine size={14} />
                {result.cleanStats.excludedCount} excluidas por limpieza
              </span>
            )}
            {rejectedIds.size > 0 && (
              <button
                type="button"
                className="restore-rejected-btn"
                onClick={() => {
                  setRejectedIds(new Set());
                  setActiveIndex(0);
                }}
              >
                <RotateCcw size={13} />
                Restablecer {rejectedIds.size} rechazadas
              </button>
            )}
          </div>
        )}
      </section>

      {/* Resultados del motor */}
      {isLoading ? (
        <LoadingSkeleton cardCount={2} />
      ) : loadError ? (
        <EmptyState
          icon={<Sparkles size={24} />}
          title="No se pudieron calcular recomendaciones"
          description={loadError}
          action={
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void loadData()}
            >
              Reintentar
            </button>
          }
        />
      ) : !activeRec ? (
        <EmptyState
          icon={<Shirt size={24} />}
          title="No hay suficientes prendas limpias para combinar"
          description={
            result.missingReason ??
            'Registra prendas limpias en Parte superior y Parte inferior para generar tus 5 mejores combinaciones.'
          }
          action={
            <>
              <Link to="/closet" className="btn btn-primary btn-sm">
                <Shirt size={15} />
                Ir a Mi clóset
              </Link>
              {result.cleanStats.excludedCount > 0 && (
                <Link to="/registro" className="btn btn-secondary btn-sm">
                  <WashingMachine size={15} />
                  Control de limpieza
                </Link>
              )}
              {rejectedIds.size > 0 && (
                <button
                  type="button"
                  className="btn btn-subtle btn-sm"
                  onClick={() => {
                    setRejectedIds(new Set());
                    setActiveIndex(0);
                  }}
                >
                  <RotateCcw size={15} />
                  Restablecer rechazadas
                </button>
              )}
            </>
          }
        />
      ) : (
        <section
          className="recommendations-zone"
          aria-label="Las 5 mejores recomendaciones"
        >
          {/* Selector rápido Top 5 */}
          <div className="top5-header">
            <div className="top5-title">
              <Sparkles size={17} />
              <h2>
                Top {recommendations.length}{' '}
                {recommendations.length === 1
                  ? 'combinación recomendada'
                  : 'combinaciones recomendadas'}
              </h2>
            </div>
            <span className="top5-meta">
              Evaluadas {result.totalCandidates} combinaciones limpias
            </span>
          </div>

          <div
            className="top5-tabs"
            role="tablist"
            aria-label="Elegir recomendación"
          >
            {recommendations.map((rec, idx) => (
              <button
                key={rec.id}
                type="button"
                role="tab"
                aria-selected={idx === safeIndex}
                className={`top5-tab ${idx === safeIndex ? 'is-active' : ''}`}
                onClick={() => setActiveIndex(idx)}
              >
                <span className="top5-rank">Opción #{idx + 1}</span>
                <strong className="top5-score">{rec.totalScore}%</strong>
              </button>
            ))}
          </div>

          {/* Tarjeta protagonista de la recomendación activa */}
          <article className="rec-spotlight surface-card">
            <div className="rec-visual-col">
              <div className="rec-collage-frame">
                <OutfitCollage
                  name={activeRec.suggestedName}
                  customImageUrl={matchedSavedOutfit?.image_url}
                  items={garmentsToCollageItems(activeRec.garments)}
                />
                <span className="rec-score-badge">
                  <Sparkles size={14} />
                  {activeRec.totalScore}% compatible
                </span>
              </div>
            </div>

            <div className="rec-info-col">
              <div className="rec-heading">
                <span className="rec-rank-label">
                  Recomendación #{safeIndex + 1} de {recommendations.length}
                </span>
                <h3>{activeRec.suggestedName}</h3>
              </div>

              {/* Motivos de la recomendación */}
              <div className="rec-reasons">
                <h4>Motivo de la recomendación</h4>
                <ul>
                  {activeRec.reasons.map((reason, idx) => (
                    <li key={idx}>
                      <CheckCircle2 size={14} />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Desglose transparente de puntuación 30/25/20/15/10 */}
              <div className="rec-breakdown">
                <h4>Desglose de compatibilidad</h4>
                <div className="breakdown-grid">
                  {(
                    [
                      ['Ocasión', activeRec.breakdown.occasion, 30],
                      ['Clima', activeRec.breakdown.weather, 25],
                      ['Colores', activeRec.breakdown.color, 20],
                      ['Limpieza', activeRec.breakdown.availability, 15],
                      ['Frecuencia', activeRec.breakdown.recency, 10],
                    ] as const
                  ).map(([label, pts, max]) => (
                    <div key={label} className="breakdown-row">
                      <div className="breakdown-labels">
                        <span>{label}</span>
                        <strong>
                          {pts}/{max}%
                        </strong>
                      </div>
                      <div className="breakdown-track">
                        <div
                          className="breakdown-fill"
                          style={{ width: `${Math.round((pts / max) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Prendas incluidas */}
              <div className="rec-garments">
                <h4>Prendas incluidas ({activeRec.garments.length})</h4>
                <div className="rec-garments-list">
                  {activeRec.garments.map((g) => {
                    const colorInfo = GARMENT_COLORS.find((c) => c.id === g.color);
                    return (
                      <div key={g.id} className="rec-garment-item">
                        <div className="rec-garment-thumb">
                          {g.image_url ? (
                            <img src={g.image_url} alt={g.name} />
                          ) : (
                            <Shirt size={15} />
                          )}
                        </div>
                        <div className="rec-garment-copy">
                          <strong>{g.name}</strong>
                          <span>
                            {g.subcategory} · {colorInfo?.label ?? g.color}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Acciones completas */}
              <div className="rec-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setUsageTarget(activeRec)}
                >
                  <CalendarCheck2 size={16} />
                  Registrar uso
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={Boolean(busyAction) || Boolean(matchedSavedOutfit)}
                  onClick={() => void handleSaveRecommendation(activeRec)}
                >
                  {busyAction === 'save' ? (
                    <Loader2 size={16} className="spin" />
                  ) : matchedSavedOutfit ? (
                    <BookmarkCheck size={16} />
                  ) : (
                    <Bookmark size={16} />
                  )}
                  {matchedSavedOutfit ? 'Outfit guardado' : 'Guardar outfit'}
                </button>

                <button
                  type="button"
                  className={`btn btn-secondary ${
                    matchedSavedOutfit?.is_favorite ? 'btn-fav-active' : ''
                  }`}
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleFavoriteRecommendation(activeRec)}
                >
                  {busyAction === 'favorite' ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <Heart
                      size={16}
                      fill={
                        matchedSavedOutfit?.is_favorite ? 'currentColor' : 'none'
                      }
                    />
                  )}
                  {matchedSavedOutfit?.is_favorite ? 'Favorito' : 'Favorito'}
                </button>

                {recommendations.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-subtle"
                    onClick={handleNextRecommendation}
                  >
                    <RefreshCw size={15} />
                    Ver otra
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-subtle btn-reject"
                  onClick={() => handleRejectRecommendation(activeRec)}
                >
                  <ThumbsDown size={15} />
                  Rechazar
                </button>
              </div>
            </div>
          </article>
        </section>
      )}

      {/* Modal de registro de uso directo desde la recomendación */}
      <RegisterUsageModal
        open={Boolean(usageTarget)}
        preselectedOutfit={
          usageTarget?.existingOutfitId
            ? outfits.find((o) => o.id === usageTarget.existingOutfitId) ?? null
            : null
        }
        directRecommendation={
          usageTarget && !usageTarget.existingOutfitId
            ? {
                name: usageTarget.suggestedName,
                garments: usageTarget.garments,
              }
            : null
        }
        onClose={() => setUsageTarget(null)}
        onConfirm={async (params) => {
          if (!userId) return;
          await registerUsage(userId, params);
          await loadData();
          showToast(
            'success',
            params.markGarmentsDirty
              ? `Uso registrado y prendas marcadas como sucias.`
              : `Uso de "${params.outfitName}" registrado.`
          );
        }}
      />

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
