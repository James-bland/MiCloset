import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  Clock,
  Flame,
  Layers,
  Shirt,
  TrendingDown,
  WashingMachine,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { useAuth } from '../../context/AuthContext';
import { fetchUserGarments } from '../../services/closetService';
import { fetchUserOutfits } from '../../services/outfitService';
import {
  fetchLaundryRecords,
  fetchUsageRecords,
} from '../../services/usageService';
import { OUTFIT_CATEGORIES } from '../../utils/constants';
import type {
  Garment,
  LaundryRecord,
  Outfit,
  UsageRecord,
} from '../../types/domain';
import {
  computeClosetAnalytics,
  daysSince,
  formatDaysSince,
} from './statsCalculator';
import './StatsPage.css';

type StatsPeriod = 'week' | 'month';

export function StatsPage() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';

  const [period, setPeriod] = useState<StatsPeriod>('week');
  const [garments, setGarments] = useState<Garment[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [usageRecords, setUsageRecords] = useState<UsageRecord[]>([]);
  const [laundryRecords, setLaundryRecords] = useState<LaundryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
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
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar tus estadísticas.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const analytics = useMemo(
    () =>
      computeClosetAnalytics({
        garments,
        outfits,
        usageRecords,
        laundryRecords,
      }),
    [garments, outfits, usageRecords, laundryRecords]
  );

  const activeSeries =
    period === 'week' ? analytics.weeklySeries : analytics.monthlySeries;
  const maxBarValue = Math.max(1, ...activeSeries.map((p) => p.value));
  const maxGarmentUses = Math.max(
    1,
    ...analytics.mostUsedGarments.map((g) => g.usage_count)
  );
  const maxOutfitUses = Math.max(
    1,
    ...analytics.mostUsedOutfits.map((o) => o.usage_count)
  );
  const maxWashes = Math.max(
    1,
    ...analytics.washesByGarment.map((g) => g.wash_count)
  );

  return (
    <div className="stats-page">
      <PageHeader
        eyebrow="Análisis personal"
        title="Estadísticas"
        subtitle="Frecuencia de uso semanal y mensual, rotación de prendas, días sin uso y lavados por prenda."
        actions={
          <SegmentedControl
            ariaLabel="Periodo de gráfico"
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'week', label: 'Por semana' },
              { value: 'month', label: 'Por mes' },
            ]}
          />
        }
      />

      {isLoading ? (
        <LoadingSkeleton cardCount={4} />
      ) : loadError ? (
        <EmptyState
          icon={<BarChart3 size={24} />}
          title="No se pudieron cargar las estadísticas"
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
      ) : (
        <div className="stats-layout">
          {/* Resumen numérico */}
          <section className="stats-summary-grid" aria-label="Resumen de actividad">
            <StatCard
              label="Usos esta semana"
              value={analytics.usesThisWeek}
              icon={<CalendarDays size={18} />}
              tone="accent"
            />
            <StatCard
              label="Usos este mes"
              value={analytics.usesThisMonth}
              icon={<CalendarCheck2 size={18} />}
              tone="clean"
            />
            <StatCard
              label="Usos acumulados"
              value={analytics.totalUses}
              icon={<BarChart3 size={18} />}
              tone="neutral"
            />
            <StatCard
              label="Lavados registrados"
              value={analytics.totalWashes}
              icon={<WashingMachine size={18} />}
              tone="laundry"
            />
          </section>

          {/* Gráfico de barras verticales: Usos por semana / mes */}
          <section className="stats-panel surface-card">
            <div className="stats-panel-header">
              <div className="stats-card-title">
                <BarChart3 size={17} />
                <h2>
                  {period === 'week'
                    ? 'Cantidad de usos por semana (últimas 8 semanas)'
                    : 'Cantidad de usos por mes (últimos 6 meses)'}
                </h2>
              </div>
              <span className="stats-panel-meta">
                {analytics.totalUses}{' '}
                {analytics.totalUses === 1 ? 'registro total' : 'registros totales'}
              </span>
            </div>

            {analytics.totalUses === 0 ? (
              <p className="stats-empty-inline">
                Aún no hay usos registrados. Cuando registres tus outfits en{' '}
                <strong>Registro</strong>, verás aquí la evolución por semana y por
                mes.
              </p>
            ) : (
              <div
                className="bar-chart"
                role="img"
                aria-label="Gráfico de usos por periodo"
              >
                {activeSeries.map((point) => {
                  const pct = Math.round((point.value / maxBarValue) * 100);
                  return (
                    <div key={point.key} className="bar-col">
                      <span className="bar-value">{point.value}</span>
                      <div className="bar-track">
                        <div
                          className={`bar-fill ${point.value === 0 ? 'is-zero' : ''}`}
                          style={{ height: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                      <span className="bar-label">{point.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Rankings de prendas: más y menos utilizadas + días desde último uso */}
          <div className="stats-two-col">
            <section className="stats-panel surface-card">
              <div className="stats-card-title">
                <Flame size={17} />
                <h2>Prendas más utilizadas</h2>
              </div>

              {analytics.mostUsedGarments.length === 0 ? (
                <p className="stats-empty-inline">
                  Todavía ninguna prenda tiene usos registrados.
                </p>
              ) : (
                <ul className="ranking-list">
                  {analytics.mostUsedGarments.map((g) => {
                    const days = daysSince(g.last_used_at);
                    const widthPct = Math.round(
                      (g.usage_count / maxGarmentUses) * 100
                    );
                    return (
                      <li key={g.id} className="ranking-item">
                        <div className="ranking-top">
                          <div className="ranking-identity">
                            <div className="ranking-thumb">
                              {g.image_url ? (
                                <img src={g.image_url} alt={g.name} loading="lazy" />
                              ) : (
                                <Shirt size={15} />
                              )}
                            </div>
                            <div className="ranking-copy">
                              <strong>{g.name}</strong>
                              <span>
                                {g.subcategory} ·{' '}
                                <Clock size={11} className="inline-clock" />{' '}
                                {formatDaysSince(days)}
                              </span>
                            </div>
                          </div>
                          <span className="ranking-count">
                            {g.usage_count}{' '}
                            {g.usage_count === 1 ? 'uso' : 'usos'}
                          </span>
                        </div>
                        <div className="hbar-track">
                          <div
                            className="hbar-fill hbar-accent"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="stats-panel surface-card">
              <div className="stats-card-title">
                <TrendingDown size={17} />
                <h2>Prendas menos utilizadas</h2>
              </div>

              {analytics.leastUsedGarments.length === 0 ? (
                <p className="stats-empty-inline">
                  Registra prendas en Mi clóset para analizar cuáles llevan más
                  tiempo sin usarse.
                </p>
              ) : (
                <ul className="ranking-list">
                  {analytics.leastUsedGarments.map((g) => {
                    const days = daysSince(g.last_used_at);
                    return (
                      <li key={g.id} className="ranking-item">
                        <div className="ranking-top">
                          <div className="ranking-identity">
                            <div className="ranking-thumb">
                              {g.image_url ? (
                                <img src={g.image_url} alt={g.name} loading="lazy" />
                              ) : (
                                <Shirt size={15} />
                              )}
                            </div>
                            <div className="ranking-copy">
                              <strong>{g.name}</strong>
                              <span>{g.subcategory}</span>
                            </div>
                          </div>
                          <div className="ranking-right-meta">
                            <span className="ranking-count">
                              {g.usage_count}{' '}
                              {g.usage_count === 1 ? 'uso' : 'usos'}
                            </span>
                            <span className="days-pill">
                              {formatDaysSince(days)}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Rankings de outfits: más y menos utilizados */}
          <div className="stats-two-col">
            <section className="stats-panel surface-card">
              <div className="stats-card-title">
                <Layers size={17} />
                <h2>Outfits más utilizados</h2>
              </div>

              {analytics.mostUsedOutfits.length === 0 ? (
                <p className="stats-empty-inline">
                  Aún no hay outfits con usos registrados.
                </p>
              ) : (
                <ul className="ranking-list">
                  {analytics.mostUsedOutfits.map((o) => {
                    const days = daysSince(o.last_used_at);
                    const catLabel =
                      OUTFIT_CATEGORIES.find((c) => c.value === o.category)
                        ?.label ?? o.category;
                    const widthPct = Math.round(
                      (o.usage_count / maxOutfitUses) * 100
                    );
                    return (
                      <li key={o.id} className="ranking-item">
                        <div className="ranking-top">
                          <div className="ranking-copy">
                            <strong>{o.name}</strong>
                            <span>
                              {catLabel} · {formatDaysSince(days)}
                            </span>
                          </div>
                          <span className="ranking-count">
                            {o.usage_count}{' '}
                            {o.usage_count === 1 ? 'uso' : 'usos'}
                          </span>
                        </div>
                        <div className="hbar-track">
                          <div
                            className="hbar-fill hbar-clean"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="stats-panel surface-card">
              <div className="stats-card-title">
                <Layers size={17} />
                <h2>Outfits menos utilizados</h2>
              </div>

              {analytics.leastUsedOutfits.length === 0 ? (
                <p className="stats-empty-inline">
                  Crea outfits para identificar cuáles has usado menos.
                </p>
              ) : (
                <ul className="ranking-list">
                  {analytics.leastUsedOutfits.map((o) => {
                    const days = daysSince(o.last_used_at);
                    const catLabel =
                      OUTFIT_CATEGORIES.find((c) => c.value === o.category)
                        ?.label ?? o.category;
                    return (
                      <li key={o.id} className="ranking-item">
                        <div className="ranking-top">
                          <div className="ranking-copy">
                            <strong>{o.name}</strong>
                            <span>{catLabel}</span>
                          </div>
                          <div className="ranking-right-meta">
                            <span className="ranking-count">
                              {o.usage_count}{' '}
                              {o.usage_count === 1 ? 'uso' : 'usos'}
                            </span>
                            <span className="days-pill">
                              {formatDaysSince(days)}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Cantidad de lavados por prenda */}
          <section className="stats-panel surface-card">
            <div className="stats-card-title">
              <WashingMachine size={17} />
              <h2>Cantidad de lavados por prenda</h2>
            </div>

            {garments.length === 0 ? (
              <p className="stats-empty-inline">
                Registra prendas para llevar el conteo de lavados por prenda.
              </p>
            ) : analytics.washesByGarment.every((g) => g.wash_count === 0) ? (
              <p className="stats-empty-inline">
                Aún no se registran lavados completados. Cuando pases una prenda
                sucia o en lavandería a <strong>Limpia</strong>, aparecerá aquí.
              </p>
            ) : (
              <ul className="ranking-list">
                {analytics.washesByGarment
                  .filter((g) => g.wash_count > 0)
                  .map((g) => {
                    const widthPct = Math.round((g.wash_count / maxWashes) * 100);
                    const lastWash = g.last_washed_at
                      ? new Date(g.last_washed_at).toLocaleDateString('es-MX', {
                          day: 'numeric',
                          month: 'short',
                        })
                      : null;
                    return (
                      <li key={g.id} className="ranking-item">
                        <div className="ranking-top">
                          <div className="ranking-identity">
                            <div className="ranking-thumb">
                              {g.image_url ? (
                                <img src={g.image_url} alt={g.name} loading="lazy" />
                              ) : (
                                <Shirt size={15} />
                              )}
                            </div>
                            <div className="ranking-copy">
                              <strong>{g.name}</strong>
                              <span>
                                {g.subcategory}
                                {lastWash ? ` · Último lavado: ${lastWash}` : ''}
                              </span>
                            </div>
                          </div>
                          <span className="ranking-count">
                            {g.wash_count}{' '}
                            {g.wash_count === 1 ? 'lavado' : 'lavados'}
                          </span>
                        </div>
                        <div className="hbar-track">
                          <div
                            className="hbar-fill hbar-laundry"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
