import {
  GARMENT_COLORS,
  GENERATOR_OCCASIONS,
  GENERATOR_SCORE_WEIGHTS,
  WEATHER_CONDITIONS,
} from '../../utils/constants';
import type {
  ColorHarmonyType,
  Garment,
  GarmentColorOption,
  GeneratorOccasion,
  Outfit,
  OutfitCategory,
  OutfitRecommendation,
  UsageRecord,
  WeatherCondition,
} from '../../types/domain';

export interface GeneratorCleanStats {
  tops: number;
  bottoms: number;
  footwear: number;
  accessories: number;
  totalClean: number;
  excludedCount: number;
}

export interface GeneratorResult {
  recommendations: OutfitRecommendation[];
  totalCandidates: number;
  missingReason: string | null;
  cleanStats: GeneratorCleanStats;
}

const COLOR_MAP = new Map<string, GarmentColorOption>(
  GARMENT_COLORS.map((c) => [c.id, c])
);

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function buildComboId(garments: Garment[]): string {
  return garments
    .map((g) => g.id)
    .sort()
    .join('__');
}

/**
 * Mapeo de ocasión del generador a categoría compatible al guardar un outfit.
 */
export function occasionToOutfitCategory(
  occasion: GeneratorOccasion
): OutfitCategory {
  if (occasion === 'cualquiera') return 'casual';
  return occasion;
}

/**
 * 1. PUNTUACIÓN DE OCASIÓN (0–30 pts)
 */
function garmentOccasionAffinity(
  garment: Garment,
  occasion: GeneratorOccasion
): number {
  if (occasion === 'cualquiera') return 0.9;

  const sub = normalizeText(`${garment.subcategory} ${garment.name}`);

  const isShirt = /camisa|blusa|saco|blazer|traje/.test(sub);
  const isPolo = /polo/.test(sub);
  const isTee = /playera|camiseta|top/.test(sub);
  const isHoodie = /hoodie|sudadera/.test(sub);
  const isSweater = /sueter|cardigan|jersey/.test(sub);
  const isJacket = /chamarra|abrigo|gabardina|chaqueta/.test(sub);

  const isFormalPants = /pantalon.*formal|vestir|traje/.test(sub);
  const isCasualPants = /pantalon.*casual|chino|gabardina/.test(sub);
  const isJeans = /mezclilla|jean|vaquero/.test(sub);
  const isJoggers = /pants|deportiv|jogger|legging/.test(sub);
  const isShorts = /short|bermuda/.test(sub);

  const isFormalShoes = /zapato.*formal|mocasin|oxford|tacon/.test(sub);
  const isSneakers = /tenis|sneaker|deportiv/.test(sub);
  const isBoots = /bota|botin/.test(sub);
  const isSandals = /sandalia|chancla/.test(sub);

  const isCap = /gorra|sombrero/.test(sub);
  const isWatchOrBelt = /reloj|cinturon/.test(sub);

  switch (occasion) {
    case 'formal':
      if (isShirt || isFormalPants || isFormalShoes || isWatchOrBelt) return 1.0;
      if (isSweater || isJacket || isCasualPants || isBoots) return 0.7;
      if (isPolo) return 0.55;
      if (isJeans || isSneakers) return 0.3;
      if (isHoodie || isJoggers || isShorts || isSandals || isCap) return 0.1;
      return 0.6;

    case 'semiformal':
      if (
        isShirt ||
        isPolo ||
        isSweater ||
        isCasualPants ||
        isFormalPants ||
        isFormalShoes ||
        isBoots ||
        isWatchOrBelt
      ) {
        return 1.0;
      }
      if (isJacket || isJeans || isSneakers) return 0.8;
      if (isTee) return 0.55;
      if (isHoodie || isJoggers || isShorts || isSandals || isCap) return 0.25;
      return 0.7;

    case 'casual':
      if (
        isTee ||
        isPolo ||
        isHoodie ||
        isSweater ||
        isJacket ||
        isJeans ||
        isCasualPants ||
        isShorts ||
        isSneakers ||
        isBoots ||
        isCap ||
        isWatchOrBelt
      ) {
        return 1.0;
      }
      if (isShirt || isSandals || isJoggers) return 0.8;
      if (isFormalPants || isFormalShoes) return 0.45;
      return 0.8;

    case 'universidad':
      if (
        isTee ||
        isPolo ||
        isHoodie ||
        isSweater ||
        isJacket ||
        isJeans ||
        isCasualPants ||
        isSneakers ||
        isCap
      ) {
        return 1.0;
      }
      if (isShirt || isBoots || isShorts || isJoggers || isWatchOrBelt) {
        return 0.8;
      }
      if (isFormalPants || isFormalShoes || isSandals) return 0.4;
      return 0.8;

    case 'deportivo':
      if (isTee || isHoodie || isJoggers || isShorts || isSneakers || isCap) {
        return 1.0;
      }
      if (isJacket || isPolo) return 0.6;
      if (isSandals) return 0.5;
      if (
        isShirt ||
        isSweater ||
        isFormalPants ||
        isCasualPants ||
        isJeans ||
        isFormalShoes ||
        isBoots
      ) {
        return 0.15;
      }
      return 0.5;

    case 'fiesta':
      if (
        isShirt ||
        isJacket ||
        isSweater ||
        isCasualPants ||
        isFormalPants ||
        isJeans ||
        isFormalShoes ||
        isBoots ||
        isWatchOrBelt
      ) {
        return 1.0;
      }
      if (isPolo || isSneakers) return 0.8;
      if (isTee) return 0.65;
      if (isHoodie || isJoggers || isShorts || isSandals || isCap) return 0.25;
      return 0.7;

    case 'viaje':
      if (
        isTee ||
        isPolo ||
        isHoodie ||
        isJacket ||
        isJeans ||
        isCasualPants ||
        isJoggers ||
        isShorts ||
        isSneakers ||
        isCap
      ) {
        return 1.0;
      }
      if (isSweater || isShirt || isBoots || isSandals || isWatchOrBelt) {
        return 0.75;
      }
      if (isFormalPants || isFormalShoes) return 0.35;
      return 0.75;
  }
}

export function scoreOccasion(
  garments: Garment[],
  occasion: GeneratorOccasion,
  matchedOutfit?: Outfit
): { score: number; reason: string } {
  const max = GENERATOR_SCORE_WEIGHTS.occasion; // 30
  if (garments.length === 0) {
    return { score: 0, reason: 'Sin prendas para evaluar ocasión.' };
  }

  const avgAffinity =
    garments.reduce((sum, g) => sum + garmentOccasionAffinity(g, occasion), 0) /
    garments.length;

  let rawScore = avgAffinity * max;

  // Bonus si coincide con un outfit guardado por el usuario para la misma ocasión
  if (
    matchedOutfit &&
    occasion !== 'cualquiera' &&
    matchedOutfit.category === occasion
  ) {
    rawScore = Math.min(max, rawScore + 3);
  }

  const score = Math.round(clamp(rawScore, 0, max));
  const occasionLabel =
    GENERATOR_OCCASIONS.find((o) => o.value === occasion)?.label ?? occasion;

  const reason =
    occasion === 'cualquiera'
      ? 'Combinación versátil adaptable a cualquier ocasión'
      : score >= 25
        ? `Excelente ajuste para ocasión ${occasionLabel.toLowerCase()}`
        : score >= 18
          ? `Buena opción para ${occasionLabel.toLowerCase()}`
          : `Alternativa funcional para ${occasionLabel.toLowerCase()}`;

  return { score, reason };
}

/**
 * 2. PUNTUACIÓN DE CLIMA (0–25 pts)
 */
function garmentWeatherAffinity(
  garment: Garment,
  weather: WeatherCondition
): number {
  const sub = normalizeText(`${garment.subcategory} ${garment.name}`);

  const isLightTop = /playera|polo|camisa|camiseta/.test(sub);
  const isWarmLayer = /hoodie|sudadera|sueter|chamarra|abrigo|chaqueta/.test(sub);
  const isJacket = /chamarra|abrigo|impermeable|gabardina|chaqueta/.test(sub);

  const isShorts = /short|bermuda/.test(sub);
  const isLongPants = /pantalon|mezclilla|pants|jean|jogger/.test(sub);

  const isSandals = /sandalia/.test(sub);
  const isBoots = /bota|botin/.test(sub);
  const isClosedShoes = /tenis|zapato|bota|botin/.test(sub);

  switch (weather) {
    case 'caluroso':
      if (isLightTop || isShorts || isSandals) return 1.0;
      if (isClosedShoes && !isBoots) return 0.85;
      if (isLongPants) return 0.65;
      if (isBoots) return 0.3;
      if (isWarmLayer) return 0.15;
      return 0.8;

    case 'templado':
      if (isLightTop || isLongPants || isClosedShoes) return 1.0;
      if (isWarmLayer || isShorts) return 0.85;
      if (isSandals) return 0.7;
      return 0.9;

    case 'frio':
      if (isWarmLayer || isLongPants || isBoots) return 1.0;
      if (isClosedShoes) return 0.85;
      if (isLightTop) return 0.55;
      if (isShorts || isSandals) return 0.1;
      return 0.75;

    case 'lluvioso':
      if (isJacket || isLongPants || isBoots) return 1.0;
      if (isWarmLayer || isClosedShoes) return 0.85;
      if (isLightTop) return 0.7;
      if (isShorts || isSandals) return 0.15;
      return 0.75;
  }
}

export function scoreWeather(
  garments: Garment[],
  weather: WeatherCondition
): { score: number; reason: string } {
  const max = GENERATOR_SCORE_WEIGHTS.weather; // 25
  if (garments.length === 0) {
    return { score: 0, reason: 'Sin prendas para evaluar clima.' };
  }

  const avgAffinity =
    garments.reduce((sum, g) => sum + garmentWeatherAffinity(g, weather), 0) /
    garments.length;

  const score = Math.round(clamp(avgAffinity * max, 0, max));
  const weatherLabel =
    WEATHER_CONDITIONS.find((w) => w.value === weather)?.label ?? weather;

  const reason =
    score >= 21
      ? `Ideal para clima ${weatherLabel.toLowerCase()}`
      : score >= 15
        ? `Adecuado para clima ${weatherLabel.toLowerCase()}`
        : `Combinación usable en clima ${weatherLabel.toLowerCase()}`;

  return { score, reason };
}

/**
 * 3. PUNTUACIÓN DE ARMONÍA CROMÁTICA (0–20 pts)
 * Reglas: Neutros, Monocromáticos, Análogos y Complementarios.
 */
function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

export function analyzeColorHarmony(colorIds: string[]): {
  score: number;
  harmonyType: ColorHarmonyType;
  reason: string;
} {
  const max = GENERATOR_SCORE_WEIGHTS.color; // 20
  const resolved = colorIds
    .map((id) => COLOR_MAP.get(id))
    .filter((c): c is GarmentColorOption => Boolean(c));

  if (resolved.length <= 1) {
    return {
      score: max,
      harmonyType: 'monochromatic',
      reason: 'Base cromática uniforme y fácil de combinar',
    };
  }

  const uniqueIds = Array.from(new Set(resolved.map((c) => c.id)));
  const labels = uniqueIds
    .slice(0, 3)
    .map((id) => COLOR_MAP.get(id)?.label ?? id)
    .join(' + ');

  // 1) Monocromático exacto
  if (uniqueIds.length === 1) {
    return {
      score: 19,
      harmonyType: 'monochromatic',
      reason: `Estilo monocromático equilibrado (${labels})`,
    };
  }

  const chromatic = resolved.filter((c) => !c.isNeutral && c.hue !== undefined);
  const uniqueChromaticHues = Array.from(
    new Set(chromatic.map((c) => c.hue as number))
  );

  // 2) Todos neutros (negro, blanco, gris, beige, café, azul marino, verde oliva)
  if (chromatic.length === 0) {
    return {
      score: 20,
      harmonyType: 'neutral',
      reason: `Paleta neutra limpia y atemporal (${labels})`,
    };
  }

  // 3) Neutros + 1 acento de color (o familia monocromática del mismo tono)
  if (uniqueChromaticHues.length === 1) {
    return {
      score: 19,
      harmonyType: resolved.some((c) => c.isNeutral) ? 'neutral' : 'monochromatic',
      reason: resolved.some((c) => c.isNeutral)
        ? `Base neutra con acento armonioso (${labels})`
        : `Combinación monocromática coherente (${labels})`,
    };
  }

  // 4) Evaluar pares de colores cromáticos en la rueda
  if (uniqueChromaticHues.length === 2) {
    const dist = hueDistance(uniqueChromaticHues[0], uniqueChromaticHues[1]);
    if (dist <= 45) {
      return {
        score: 18,
        harmonyType: 'analogous',
        reason: `Colores análogos en armonía (${labels})`,
      };
    }
    if (dist >= 145 && dist <= 215) {
      return {
        score: 17,
        harmonyType: 'complementary',
        reason: `Contraste complementario equilibrado (${labels})`,
      };
    }
    return {
      score: 14,
      harmonyType: 'contrast',
      reason: `Contraste cromático moderado (${labels})`,
    };
  }

  // 3 o más colores saturados distintos: penalización controlada
  return {
    score: 11,
    harmonyType: 'contrast',
    reason: `Combinación multicolor audaz (${labels})`,
  };
}

/**
 * 4. PUNTUACIÓN DE DISPONIBILIDAD Y LIMPIEZA (0–15 pts)
 * Nota: Las prendas sucias o en lavandería ya fueron descartadas ANTES de puntuar.
 */
export function scoreAvailability(
  garments: Garment[],
  hasFootwearInCloset: boolean
): { score: number; reason: string } {
  const max = GENERATOR_SCORE_WEIGHTS.availability; // 15
  const allClean = garments.every((g) => g.cleanliness_status === 'clean');
  if (!allClean) {
    return { score: 0, reason: 'Contiene prendas no disponibles.' };
  }

  const hasTop = garments.some((g) => g.category_group === 'top');
  const hasBottom = garments.some((g) => g.category_group === 'bottom');
  const hasFootwear = garments.some((g) => g.category_group === 'footwear');

  let score: number = max;
  if (!hasTop || !hasBottom) {
    score = 11;
  } else if (hasFootwearInCloset && !hasFootwear) {
    score = 13;
  }

  return {
    score,
    reason: 'Todas las prendas están limpias y listas para usar',
  };
}

/**
 * 5. PUNTUACIÓN DE FRECUENCIA Y RECIENCIA DE USO (0–10 pts)
 * Prioriza prendas y combinaciones usadas menos recientemente.
 */
export function scoreRecency(
  garments: Garment[],
  usageRecords: UsageRecord[],
  nowMs: number = Date.now()
): { score: number; reason: string } {
  const max = GENERATOR_SCORE_WEIGHTS.recency; // 10
  if (garments.length === 0) {
    return { score: 0, reason: 'Sin historial.' };
  }

  const DAY_MS = 24 * 60 * 60 * 1000;
  const comboIds = new Set(garments.map((g) => g.id));

  // Verificar cuándo se usó por última vez esta misma combinación exacta
  let lastComboUseDays: number | null = null;
  for (const rec of usageRecords) {
    const recIds = rec.garment_ids ?? [];
    if (
      recIds.length > 0 &&
      garments.every((g) => recIds.includes(g.id)) &&
      recIds.length === comboIds.size
    ) {
      const daysAgo = Math.max(
        0,
        (nowMs - new Date(rec.used_at).getTime()) / DAY_MS
      );
      if (lastComboUseDays === null || daysAgo < lastComboUseDays) {
        lastComboUseDays = daysAgo;
      }
    }
  }

  // Calcular frescura promedio por prenda según días desde último uso y usos totales
  const garmentScores = garments.map((g) => {
    if (!g.last_used_at) return 1.0; // Nunca usada: máxima prioridad
    const daysAgo = Math.max(
      0,
      (nowMs - new Date(g.last_used_at).getTime()) / DAY_MS
    );
    const recencyPart = Math.min(1, daysAgo / 14); // 14+ días = 1.0
    const lowUsageBonus = 1 / (1 + g.usage_count * 0.12);
    return recencyPart * 0.75 + lowUsageBonus * 0.25;
  });

  let normalized =
    garmentScores.reduce((sum, s) => sum + s, 0) / garmentScores.length;

  // Penalización adicional si esta combinación exacta se usó hace pocos días
  if (lastComboUseDays !== null && lastComboUseDays < 7) {
    normalized *= 0.45 + (lastComboUseDays / 7) * 0.4;
  }

  const score = Math.round(clamp(normalized * max, 0, max));

  const neverUsedAll = garments.every((g) => !g.last_used_at);
  const reason = neverUsedAll
    ? 'Combinación fresca con prendas sin uso reciente'
    : score >= 8
      ? 'Priorizada por llevar varios días sin utilizarse'
      : score >= 5
        ? 'Buen equilibrio de rotación en tu clóset'
        : 'Combinación utilizada recientemente';

  return { score, reason };
}

function buildSuggestedName(
  garments: Garment[],
  occasion: GeneratorOccasion,
  weather: WeatherCondition,
  matchedOutfit?: Outfit
): string {
  if (matchedOutfit) return matchedOutfit.name;

  const occasionLabel =
    occasion === 'cualquiera'
      ? 'Look equilibrado'
      : GENERATOR_OCCASIONS.find((o) => o.value === occasion)?.label ?? 'Look';
  const weatherLabel =
    WEATHER_CONDITIONS.find((w) => w.value === weather)?.label ?? '';

  const top = garments.find((g) => g.category_group === 'top');
  if (top) {
    return `${occasionLabel} con ${top.subcategory.toLowerCase()}`;
  }
  return `${occasionLabel} (${weatherLabel})`;
}

/**
 * MOTOR PRINCIPAL: genera las 5 mejores combinaciones posibles usando SOLO prendas limpias.
 */
export function generateOutfitRecommendations(params: {
  garments: Garment[];
  outfits: Outfit[];
  usageRecords: UsageRecord[];
  occasion: GeneratorOccasion;
  weather: WeatherCondition;
  rejectedIds?: Set<string>;
  limit?: number;
  nowMs?: number;
}): GeneratorResult {
  const {
    garments,
    outfits,
    usageRecords,
    occasion,
    weather,
    rejectedIds = new Set<string>(),
    limit = 5,
    nowMs = Date.now(),
  } = params;

  // PASO 1: Descartar TODAS las prendas sucias o en lavandería ANTES de puntuar
  const cleanGarments = garments.filter(
    (g) => !g.is_archived && g.cleanliness_status === 'clean'
  );
  const excludedCount = garments.filter(
    (g) => !g.is_archived && g.cleanliness_status !== 'clean'
  ).length;

  const tops = cleanGarments.filter((g) => g.category_group === 'top');
  const bottoms = cleanGarments.filter((g) => g.category_group === 'bottom');
  const footwear = cleanGarments.filter((g) => g.category_group === 'footwear');
  const accessories = cleanGarments.filter(
    (g) => g.category_group === 'accessory'
  );

  const cleanStats: GeneratorCleanStats = {
    tops: tops.length,
    bottoms: bottoms.length,
    footwear: footwear.length,
    accessories: accessories.length,
    totalClean: cleanGarments.length,
    excludedCount,
  };

  // Mapa de outfits existentes que tengan TODAS sus prendas vivas y limpias
  const existingCleanOutfitByCombo = new Map<string, Outfit>();
  const validSavedOutfitCombos: Array<{ outfit: Outfit; garments: Garment[] }> =
    [];

  for (const outfit of outfits) {
    const items = outfit.items ?? [];
    if (items.length < 2) continue;
    const allLiveAndClean = items.every(
      (i) => !i.is_deleted && i.garment && i.garment.cleanliness_status === 'clean'
    );
    if (!allLiveAndClean) continue;
    const comboGarments = items
      .map((i) => i.garment)
      .filter((g): g is Garment => Boolean(g));
    const comboId = buildComboId(comboGarments);
    existingCleanOutfitByCombo.set(comboId, outfit);
    validSavedOutfitCombos.push({ outfit, garments: comboGarments });
  }

  // Verificar si existen suficientes prendas limpias para formar combinaciones
  if ((tops.length === 0 || bottoms.length === 0) && validSavedOutfitCombos.length === 0) {
    const missingParts: string[] = [];
    if (tops.length === 0) missingParts.push('1 prenda limpia en Parte superior');
    if (bottoms.length === 0) missingParts.push('1 prenda limpia en Parte inferior');

    const dirtyHint =
      excludedCount > 0
        ? ` Actualmente tienes ${excludedCount} ${
            excludedCount === 1 ? 'prenda sucia o en lavandería' : 'prendas sucias o en lavandería'
          } que fueron excluidas automáticamente.`
        : '';

    return {
      recommendations: [],
      totalCandidates: 0,
      missingReason: `Necesitas al menos ${missingParts.join(' y ')} para generar combinaciones.${dirtyHint}`,
      cleanStats,
    };
  }

  // Pre-ordenar cada grupo si el clóset es muy grande para mantener rendimiento instantáneo
  const preRank = (list: Garment[], cap: number): Garment[] => {
    if (list.length <= cap) return list;
    return [...list]
      .sort((a, b) => {
        const scoreA =
          garmentOccasionAffinity(a, occasion) * 30 +
          garmentWeatherAffinity(a, weather) * 25 +
          (a.last_used_at ? 0 : 8);
        const scoreB =
          garmentOccasionAffinity(b, occasion) * 30 +
          garmentWeatherAffinity(b, weather) * 25 +
          (b.last_used_at ? 0 : 8);
        return scoreB - scoreA;
      })
      .slice(0, cap);
  };

  const rankedTops = preRank(tops, 14);
  const rankedBottoms = preRank(bottoms, 12);
  const rankedFootwear = preRank(footwear, 8);
  const rankedAccessories = preRank(accessories, 4);

  const hasFootwearInCloset = footwear.length > 0;
  const candidateMap = new Map<string, Garment[]>();

  // Incluir outfits guardados completamente limpios como candidatos
  for (const saved of validSavedOutfitCombos) {
    const id = buildComboId(saved.garments);
    if (!rejectedIds.has(id)) {
      candidateMap.set(id, saved.garments);
    }
  }

  // Generar combinaciones desde prendas limpias reales (Top + Bottom + Calzado opcional + Accesorio opcional)
  const footwearSlots: Array<Garment | null> =
    rankedFootwear.length > 0 ? rankedFootwear : [null];

  for (const top of rankedTops) {
    for (const bottom of rankedBottoms) {
      for (const shoe of footwearSlots) {
        const baseCombo = shoe ? [top, bottom, shoe] : [top, bottom];
        const baseId = buildComboId(baseCombo);

        if (!rejectedIds.has(baseId) && !candidateMap.has(baseId)) {
          candidateMap.set(baseId, baseCombo);
        }

        // Si hay accesorios limpios compatibles, ofrecer también la variante con el mejor accesorio
        if (rankedAccessories.length > 0) {
          let bestAcc: Garment | null = null;
          let bestAccScore = -1;
          for (const acc of rankedAccessories) {
            const occ = garmentOccasionAffinity(acc, occasion);
            const col = analyzeColorHarmony([
              ...baseCombo.map((g) => g.color),
              acc.color,
            ]).score;
            const total = occ * 10 + col;
            if (total > bestAccScore) {
              bestAccScore = total;
              bestAcc = acc;
            }
          }
          if (bestAcc && garmentOccasionAffinity(bestAcc, occasion) >= 0.7) {
            const withAcc = [...baseCombo, bestAcc];
            const accId = buildComboId(withAcc);
            if (!rejectedIds.has(accId) && !candidateMap.has(accId)) {
              candidateMap.set(accId, withAcc);
            }
          }
        }
      }
    }
  }

  // Evaluar todas las candidatas con el algoritmo ponderado 30 / 25 / 20 / 15 / 10
  const scored: OutfitRecommendation[] = [];

  for (const [id, comboGarments] of candidateMap.entries()) {
    const matchedOutfit = existingCleanOutfitByCombo.get(id);
    const occasionRes = scoreOccasion(comboGarments, occasion, matchedOutfit);
    const weatherRes = scoreWeather(comboGarments, weather);
    const colorRes = analyzeColorHarmony(comboGarments.map((g) => g.color));
    const availRes = scoreAvailability(comboGarments, hasFootwearInCloset);
    const recencyRes = scoreRecency(comboGarments, usageRecords, nowMs);

    const totalScore = clamp(
      occasionRes.score +
        weatherRes.score +
        colorRes.score +
        availRes.score +
        recencyRes.score,
      0,
      100
    );

    const reasons = [
      occasionRes.reason,
      weatherRes.reason,
      colorRes.reason,
      recencyRes.reason,
    ];

    if (matchedOutfit) {
      reasons.unshift(`Coincide con tu outfit guardado «${matchedOutfit.name}»`);
    }

    scored.push({
      id,
      suggestedName: buildSuggestedName(
        comboGarments,
        occasion,
        weather,
        matchedOutfit
      ),
      garments: comboGarments,
      totalScore,
      breakdown: {
        occasion: occasionRes.score,
        weather: weatherRes.score,
        color: colorRes.score,
        availability: availRes.score,
        recency: recencyRes.score,
      },
      harmonyType: colorRes.harmonyType,
      reasons,
      existingOutfitId: matchedOutfit?.id,
    });
  }

  scored.sort((a, b) => b.totalScore - a.totalScore);

  // Selección con diversidad: prioriza pares (top + bottom) distintos antes de repetir el mismo núcleo
  const selected: OutfitRecommendation[] = [];
  const usedCorePairs = new Set<string>();
  const overflow: OutfitRecommendation[] = [];

  for (const rec of scored) {
    if (selected.length >= limit) break;
    const topId = rec.garments.find((g) => g.category_group === 'top')?.id ?? '';
    const bottomId =
      rec.garments.find((g) => g.category_group === 'bottom')?.id ?? '';
    const coreKey = topId && bottomId ? `${topId}:${bottomId}` : rec.id;

    if (!usedCorePairs.has(coreKey)) {
      usedCorePairs.add(coreKey);
      selected.push(rec);
    } else {
      overflow.push(rec);
    }
  }

  // Si aún faltan para completar las 5 mejores, rellenar con las siguientes mejores puntuadas
  for (const rec of overflow) {
    if (selected.length >= limit) break;
    selected.push(rec);
  }

  return {
    recommendations: selected,
    totalCandidates: scored.length,
    missingReason:
      selected.length === 0
        ? 'Rechazaste todas las combinaciones disponibles para estos parámetros. Puedes restablecer las rechazadas o ajustar la ocasión/clima.'
        : null,
    cleanStats,
  };
}
