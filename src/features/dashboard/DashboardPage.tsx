import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Droplets,
  Flame,
  Layers,
  Shirt,
  Sparkles,
  WashingMachine,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { useAuth } from '../../context/AuthContext';
import { fetchUserGarments } from '../../services/closetService';
import { fetchUserOutfits } from '../../services/outfitService';
import {
  fetchUsageRecords,
  type EnrichedUsageRecord,
} from '../../services/usageService';
import { OUTFIT_CATEGORIES } from '../../utils/constants';
import { OutfitCollage } from '../outfits/OutfitCollage';
import { daysSince, formatDaysSince } from '../stats/statsCalculator';
import type { Garment, Outfit } from '../../types/domain';
import './DashboardPage.css';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export function DashboardPage() {
  const { profile, session } = useAuth();
  const [garments, setGarments] = useState<Garment[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [usageRecords, setUsageRecords] = useState<EnrichedUsageRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const greetingName = profile?.display_name ? `, ${profile.display_name}` : '';

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) return;
    let active = true;
    setIsLoading(true);

    Promise.all([fetchUserGarments(userId), fetchUsageRecords(userId)])
      .then(async ([garmentList, usageList]) => {
        if (!active) return;
        const outfitList = await fetchUserOutfits(userId, garmentList);
        if (!active) return;
        setGarments(garmentList);
        setOutfits(outfitList);
        setUsageRecords(usageList);
      })
      .catch(() => {
        // Mantiene estado seguro sin bloquear el panel
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session?.user.id]);

  const cleanCount = garments.filter((g) => g.cleanliness_status === 'clean').length;
  const dirtyCount = garments.filter((g) => g.cleanliness_status === 'dirty').length;
  const laundryCount = garments.filter(
    (g) => g.cleanliness_status === 'laundry'
  ).length;

  const topOutfit = useMemo(() => {
    const used = outfits.filter((o) => o.usage_count > 0);
    if (used.length === 0) return null;
    return [...used].sort((a, b) => b.usage_count - a.usage_count)[0];
  }, [outfits]);

  const topGarments = useMemo(() => {
    return [...garments]
      .filter((g) => g.usage_count > 0)
      .sort((a, b) => b.usage_count - a.usage_count)
      .slice(0, 4);
  }, [garments]);

  const recentUses = useMemo(() => usageRecords.slice(0, 5), [usageRecords]);

  return (
    <div className="dashboard-page">
      <PageHeader
        eyebrow="MiCloset · Panel principal"
        title={`${getGreeting()}${greetingName}`}
        subtitle="Resumen en tiempo real de tus prendas, outfits, estado de limpieza y actividad."
        actions={
          <Link to="/stats" className="btn btn-secondary btn-sm">
            <BarChart3 size={15} />
            Ver estadísticas
          </Link>
        }
      />

      {/* Acceso destacado al generador de outfits */}
      <section className="generator-banner" aria-label="Generador inteligente">
        <div className="generator-banner-copy">
          <span className="banner-pill">
            <Sparkles size={14} />
            Generador inteligente
          </span>
          <h2>¿Qué me pongo hoy?</h2>
          <p>
            Obtén hasta 5 combinaciones inteligentes según ocasión, clima, armonía de
            colores, limpieza y frecuencia de uso.
          </p>
        </div>
        <Link to="/generator" className="btn btn-primary banner-cta">
          Abrir generador
          <ArrowRight size={16} />
        </Link>
      </section>

      {/* Métricas principales reales */}
      <section className="metrics-grid" aria-label="Resumen del clóset">
        <StatCard
          label="Total de prendas"
          value={garments.length}
          icon={<Shirt size={18} />}
          tone="accent"
        />
        <StatCard
          label="Total de outfits"
          value={outfits.length}
          icon={<Layers size={18} />}
          tone="neutral"
        />
        <StatCard
          label="Prendas limpias"
          value={cleanCount}
          icon={<CheckCircle2 size={18} />}
          tone="clean"
        />
        <StatCard
          label="Prendas sucias"
          value={dirtyCount}
          icon={<Droplets size={18} />}
          tone="dirty"
        />
        <StatCard
          label="En lavandería"
          value={laundryCount}
          icon={<WashingMachine size={18} />}
          tone="laundry"
        />
      </section>

      {/* Bloques dinámicos de actividad real */}
      {isLoading ? (
        <LoadingSkeleton cardCount={3} />
      ) : (
        <section className="dashboard-sections">
          {/* 1. Outfit más utilizado */}
          <div className="dashboard-section-block">
            <div className="section-heading">
              <div className="section-heading-left">
                <Flame size={17} />
                <h3>Outfit más utilizado</h3>
              </div>
              <Link to="/outfits" className="section-link">
                Ver todos
              </Link>
            </div>

            {topOutfit ? (
              <article className="dash-top-outfit surface-card">
                <div className="dash-top-outfit-media">
                  <OutfitCollage
                    name={topOutfit.name}
                    customImageUrl={topOutfit.image_url}
                    items={topOutfit.items ?? []}
                  />
                </div>
                <div className="dash-top-outfit-body">
                  <span className="dash-pill">
                    {OUTFIT_CATEGORIES.find((c) => c.value === topOutfit.category)
                      ?.label ?? topOutfit.category}
                  </span>
                  <h4>{topOutfit.name}</h4>
                  <p>
                    Utilizado <strong>{topOutfit.usage_count}</strong>{' '}
                    {topOutfit.usage_count === 1 ? 'vez' : 'veces'} ·{' '}
                    {formatDaysSince(daysSince(topOutfit.last_used_at))}
                  </p>
                  <Link to="/outfits" className="btn btn-subtle btn-sm">
                    Ver en Outfits
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </article>
            ) : (
              <EmptyState
                compact
                icon={<Layers size={22} />}
                title="Sin usos de outfits todavía"
                description="Registra el uso de tus outfits para descubrir cuál es tu favorito."
                action={
                  <Link to="/outfits" className="btn btn-subtle btn-sm">
                    Ir a Outfits
                  </Link>
                }
              />
            )}
          </div>

          {/* 2. Prendas más utilizadas */}
          <div className="dashboard-section-block">
            <div className="section-heading">
              <div className="section-heading-left">
                <Shirt size={17} />
                <h3>Prendas más utilizadas</h3>
              </div>
              <Link to="/closet" className="section-link">
                Mi clóset
              </Link>
            </div>

            {topGarments.length > 0 ? (
              <div className="dash-top-garments surface-card">
                <ul className="dash-garments-list">
                  {topGarments.map((g) => (
                    <li key={g.id} className="dash-garment-row">
                      <div className="dash-garment-thumb">
                        {g.image_url ? (
                          <img src={g.image_url} alt={g.name} loading="lazy" />
                        ) : (
                          <Shirt size={16} />
                        )}
                      </div>
                      <div className="dash-garment-info">
                        <strong>{g.name}</strong>
                        <span>
                          {g.subcategory} ·{' '}
                          {formatDaysSince(daysSince(g.last_used_at))}
                        </span>
                      </div>
                      <span className="dash-count-badge">
                        {g.usage_count} {g.usage_count === 1 ? 'uso' : 'usos'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <EmptyState
                compact
                icon={<Shirt size={22} />}
                title="Aún sin prendas usadas"
                description="Cuando registres tus outfits diarios, aquí verás las prendas que más utilizas."
                action={
                  <Link to="/closet" className="btn btn-subtle btn-sm">
                    Explorar Mi clóset
                  </Link>
                }
              />
            )}
          </div>

          {/* 3. Últimos outfits utilizados */}
          <div className="dashboard-section-block dashboard-section-wide">
            <div className="section-heading">
              <div className="section-heading-left">
                <Clock size={17} />
                <h3>Últimos outfits utilizados</h3>
              </div>
              <Link to="/registro" className="section-link">
                Ver historial completo
              </Link>
            </div>

            {recentUses.length > 0 ? (
              <div className="dash-recent-card surface-card">
                <ul className="dash-recent-list">
                  {recentUses.map((rec) => {
                    const dateStr = new Date(rec.used_at).toLocaleString('es-MX', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    });
                    return (
                      <li key={rec.id} className="dash-recent-row">
                        <div className="dash-recent-main">
                          <strong>{rec.outfit_name_snapshot}</strong>
                          <span>{dateStr}</span>
                        </div>
                        <div className="dash-recent-thumbs">
                          {rec.garments_snapshot.slice(0, 4).map((g, idx) => {
                            const url = rec.signed_thumbnails?.[g.image_path];
                            return (
                              <span
                                key={`${rec.id}-${g.id}-${idx}`}
                                className="dash-mini-thumb"
                                title={g.name}
                              >
                                {url ? (
                                  <img src={url} alt={g.name} />
                                ) : (
                                  <Shirt size={12} />
                                )}
                              </span>
                            );
                          })}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <EmptyState
                compact
                icon={<Clock size={22} />}
                title="Aún no hay historial de uso"
                description="Cada vez que marques un outfit como usado, el historial cronológico aparecerá aquí."
                action={
                  <Link to="/registro" className="btn btn-subtle btn-sm">
                    Ir a Registro
                  </Link>
                }
              />
            )}
          </div>
        </section>
      )}
    </div>
  );
}
