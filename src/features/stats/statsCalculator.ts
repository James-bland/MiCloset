import type {
  Garment,
  LaundryRecord,
  Outfit,
  UsageRecord,
} from '../../types/domain';

export interface ChartBarPoint {
  key: string;
  label: string;
  sublabel?: string;
  value: number;
}

export interface ClosetAnalytics {
  totalUses: number;
  usesThisWeek: number;
  usesThisMonth: number;
  totalWashes: number;
  weeklySeries: ChartBarPoint[];
  monthlySeries: ChartBarPoint[];
  mostUsedGarments: Garment[];
  leastUsedGarments: Garment[];
  mostUsedOutfits: Outfit[];
  leastUsedOutfits: Outfit[];
  washesByGarment: Garment[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysSince(
  isoDate: string | null,
  nowMs: number = Date.now()
): number | null {
  if (!isoDate) return null;
  const parsed = new Date(isoDate).getTime();
  if (Number.isNaN(parsed)) return null;
  return Math.max(0, Math.floor((nowMs - parsed) / DAY_MS));
}

export function formatDaysSince(days: number | null): string {
  if (days === null) return 'Sin uso aún';
  if (days === 0) return 'Hoy';
  if (days === 1) return 'Hace 1 día';
  return `Hace ${days} días`;
}

/** Devuelve el lunes a las 00:00:00 (hora local) de la semana de `date`. */
function startOfIsoWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay(); // 0=Dom, 1=Lun...
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

export function buildWeeklyUsageSeries(
  records: UsageRecord[],
  weeksCount = 8,
  nowDate: Date = new Date()
): ChartBarPoint[] {
  const currentWeekStart = startOfIsoWeek(nowDate);
  const buckets: Array<{ startMs: number; endMs: number; point: ChartBarPoint }> =
    [];

  for (let i = weeksCount - 1; i >= 0; i -= 1) {
    const start = new Date(currentWeekStart);
    start.setDate(start.getDate() - i * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);

    const shortLabel =
      i === 0
        ? 'Esta'
        : start.toLocaleDateString('es-MX', {
            day: 'numeric',
            month: 'short',
          });

    buckets.push({
      startMs: start.getTime(),
      endMs: end.getTime(),
      point: {
        key: start.toISOString().slice(0, 10),
        label: shortLabel,
        value: 0,
      },
    });
  }

  for (const rec of records) {
    const ts = new Date(rec.used_at).getTime();
    if (Number.isNaN(ts)) continue;
    const match = buckets.find((b) => ts >= b.startMs && ts < b.endMs);
    if (match) {
      match.point.value += 1;
    }
  }

  return buckets.map((b) => b.point);
}

export function buildMonthlyUsageSeries(
  records: UsageRecord[],
  monthsCount = 6,
  nowDate: Date = new Date()
): ChartBarPoint[] {
  const buckets: Array<{ year: number; month: number; point: ChartBarPoint }> = [];

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - i, 1);
    const monthLabel = d
      .toLocaleDateString('es-MX', { month: 'short' })
      .replace('.', '');
    const capitalized =
      monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

    buckets.push({
      year: d.getFullYear(),
      month: d.getMonth(),
      point: {
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: capitalized,
        sublabel: String(d.getFullYear()),
        value: 0,
      },
    });
  }

  for (const rec of records) {
    const d = new Date(rec.used_at);
    if (Number.isNaN(d.getTime())) continue;
    const match = buckets.find(
      (b) => b.year === d.getFullYear() && b.month === d.getMonth()
    );
    if (match) {
      match.point.value += 1;
    }
  }

  return buckets.map((b) => b.point);
}

export function computeClosetAnalytics(params: {
  garments: Garment[];
  outfits: Outfit[];
  usageRecords: UsageRecord[];
  laundryRecords: LaundryRecord[];
  nowDate?: Date;
}): ClosetAnalytics {
  const {
    garments,
    outfits,
    usageRecords,
    laundryRecords,
    nowDate = new Date(),
  } = params;

  const weeklySeries = buildWeeklyUsageSeries(usageRecords, 8, nowDate);
  const monthlySeries = buildMonthlyUsageSeries(usageRecords, 6, nowDate);

  const usesThisWeek = weeklySeries[weeklySeries.length - 1]?.value ?? 0;
  const usesThisMonth = monthlySeries[monthlySeries.length - 1]?.value ?? 0;

  const totalWashes = garments.reduce((sum, g) => sum + g.wash_count, 0);
  const washEventsFallback = laundryRecords.filter(
    (r) => r.previous_status !== 'clean' && r.new_status === 'clean'
  ).length;

  const mostUsedGarments = [...garments]
    .filter((g) => g.usage_count > 0)
    .sort((a, b) => {
      if (b.usage_count !== a.usage_count) return b.usage_count - a.usage_count;
      return (
        new Date(b.last_used_at ?? 0).getTime() -
        new Date(a.last_used_at ?? 0).getTime()
      );
    })
    .slice(0, 6);

  const leastUsedGarments = [...garments]
    .sort((a, b) => {
      if (a.usage_count !== b.usage_count) return a.usage_count - b.usage_count;
      const aLast = a.last_used_at ? new Date(a.last_used_at).getTime() : 0;
      const bLast = b.last_used_at ? new Date(b.last_used_at).getTime() : 0;
      return aLast - bLast;
    })
    .slice(0, 6);

  const mostUsedOutfits = [...outfits]
    .filter((o) => o.usage_count > 0)
    .sort((a, b) => {
      if (b.usage_count !== a.usage_count) return b.usage_count - a.usage_count;
      return (
        new Date(b.last_used_at ?? 0).getTime() -
        new Date(a.last_used_at ?? 0).getTime()
      );
    })
    .slice(0, 6);

  const leastUsedOutfits = [...outfits]
    .sort((a, b) => {
      if (a.usage_count !== b.usage_count) return a.usage_count - b.usage_count;
      const aLast = a.last_used_at ? new Date(a.last_used_at).getTime() : 0;
      const bLast = b.last_used_at ? new Date(b.last_used_at).getTime() : 0;
      return aLast - bLast;
    })
    .slice(0, 6);

  const washesByGarment = [...garments]
    .sort((a, b) => b.wash_count - a.wash_count)
    .slice(0, 8);

  return {
    totalUses: usageRecords.length,
    usesThisWeek,
    usesThisMonth,
    totalWashes: Math.max(totalWashes, washEventsFallback),
    weeklySeries,
    monthlySeries,
    mostUsedGarments,
    leastUsedGarments,
    mostUsedOutfits,
    leastUsedOutfits,
    washesByGarment,
  };
}
