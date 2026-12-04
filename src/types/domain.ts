/** Estados de limpieza de una prenda */
export type CleanlinessStatus = 'clean' | 'dirty' | 'laundry';

/** Bloques principales de prendas */
export type CategoryGroup = 'top' | 'bottom' | 'footwear' | 'accessory' | 'custom';

/** Categorías de outfits */
export type OutfitCategory =
  | 'formal'
  | 'semiformal'
  | 'casual'
  | 'universidad'
  | 'deportivo'
  | 'elegante'
  | 'fiesta'
  | 'viaje'
  | 'otros';

/** Ocasiones para el generador "¿Qué me pongo hoy?" */
export type GeneratorOccasion =
  | 'formal'
  | 'semiformal'
  | 'casual'
  | 'universidad'
  | 'deportivo'
  | 'fiesta'
  | 'viaje'
  | 'cualquiera';

/** Climas soportados en V1.0 (estructura lista para futura API meteorológica) */
export type WeatherCondition = 'caluroso' | 'templado' | 'frio' | 'lluvioso';

/** Contrato extensible para integrar una API meteorológica en V2+ */
export interface WeatherSnapshot {
  condition: WeatherCondition;
  temperatureCelsius?: number;
  source: 'manual' | 'api';
  updatedAt: string;
}

/** Familia cromática para reglas de compatibilidad */
export type ColorHarmonyType =
  | 'neutral'
  | 'monochromatic'
  | 'complementary'
  | 'analogous'
  | 'contrast';

export interface GarmentColorOption {
  id: string;
  label: string;
  hex: string;
  isNeutral: boolean;
  /** Posición en rueda cromática (0–360) para colores no neutros */
  hue?: number;
}

/** Tabla: profiles */
export interface Profile {
  id: string;
  user_id: string;
  slug: string;
  display_name: string;
  avatar_color: string;
  created_at: string;
  updated_at: string;
}

/** Información pública mínima para el selector de perfiles en bienvenida */
export interface PublicProfile {
  slug: string;
  display_name: string;
  avatar_color: string;
}

/** Tabla: categories */
export interface Category {
  id: string;
  user_id: string;
  group_key: CategoryGroup;
  name: string;
  subcategories: string[];
  is_default: boolean;
  created_at: string;
}

/** Tabla: garments */
export interface Garment {
  id: string;
  user_id: string;
  name: string;
  category_id: string | null;
  category_group: CategoryGroup;
  category_name: string;
  subcategory: string;
  color: string;
  brand: string | null;
  description: string | null;
  image_path: string;
  image_url?: string;
  cleanliness_status: CleanlinessStatus;
  usage_count: number;
  last_used_at: string | null;
  wash_count: number;
  last_washed_at: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

/** Prenda resuelta dentro de un outfit (viva o preservada por snapshot) */
export interface OutfitItemView {
  link_id: string;
  garment_id: string | null;
  is_deleted: boolean;
  name: string;
  category_name: string;
  subcategory: string;
  color: string;
  image_path: string;
  image_url?: string;
  cleanliness_status?: CleanlinessStatus;
  garment?: Garment;
}

/** Tabla: outfits */
export interface Outfit {
  id: string;
  user_id: string;
  name: string;
  category: OutfitCategory;
  description: string | null;
  image_path: string | null;
  image_url?: string | null;
  usage_count: number;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
  garments?: Garment[];
  items?: OutfitItemView[];
  is_favorite?: boolean;
}

/** Tabla: outfit_garments */
export interface OutfitGarment {
  id: string;
  user_id: string;
  outfit_id: string;
  garment_id: string | null;
  /** Snapshot para preservar integridad histórica si la prenda se elimina */
  garment_snapshot: {
    name: string;
    category_name: string;
    subcategory: string;
    color: string;
    image_path: string;
  };
  position: number;
  created_at: string;
}

/** Tabla: usage_records */
export interface UsageRecord {
  id: string;
  user_id: string;
  outfit_id: string | null;
  outfit_name_snapshot: string;
  garment_ids: string[];
  garments_snapshot: Array<{
    id: string;
    name: string;
    category_name: string;
    color: string;
    image_path: string;
  }>;
  used_at: string;
  marked_dirty: boolean;
  notes: string | null;
  created_at: string;
}

/** Tabla: laundry_records */
export interface LaundryRecord {
  id: string;
  user_id: string;
  garment_id: string | null;
  garment_name_snapshot: string;
  previous_status: CleanlinessStatus;
  new_status: CleanlinessStatus;
  washed_at: string;
  created_at: string;
}

/** Tabla: favorites */
export interface Favorite {
  id: string;
  user_id: string;
  outfit_id: string;
  created_at: string;
}

/** Resultado del generador inteligente de outfits */
export interface OutfitRecommendation {
  id: string;
  suggestedName: string;
  garments: Garment[];
  totalScore: number; // 0–100
  breakdown: {
    occasion: number; // hasta 30
    weather: number; // hasta 25
    color: number; // hasta 20
    availability: number; // hasta 15
    recency: number; // hasta 10
  };
  harmonyType: ColorHarmonyType;
  reasons: string[];
  existingOutfitId?: string;
}
