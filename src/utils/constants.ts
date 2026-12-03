import type {
  CategoryGroup,
  CleanlinessStatus,
  GarmentColorOption,
  GeneratorOccasion,
  OutfitCategory,
  WeatherCondition,
} from '../types/domain';

export interface DefaultCategorySeed {
  group: CategoryGroup;
  name: string;
  subcategories: string[];
}

/** Categorías iniciales del clóset según especificación */
export const DEFAULT_CLOSET_CATEGORIES: DefaultCategorySeed[] = [
  {
    group: 'top',
    name: 'Parte superior',
    subcategories: [
      'Camisas',
      'Polos',
      'Playeras',
      'Hoodies',
      'Sudaderas',
      'Suéteres',
      'Chamarras',
    ],
  },
  {
    group: 'bottom',
    name: 'Parte inferior',
    subcategories: [
      'Pantalones de mezclilla',
      'Pantalones casuales',
      'Pantalones formales',
      'Pants deportivos',
      'Shorts',
      'Bermudas',
    ],
  },
  {
    group: 'footwear',
    name: 'Calzado',
    subcategories: ['Tenis', 'Zapatos formales', 'Botas', 'Sandalias'],
  },
  {
    group: 'accessory',
    name: 'Accesorios',
    subcategories: ['Relojes', 'Cinturones', 'Gorras', 'Otros'],
  },
];

/** Categorías disponibles para outfits */
export const OUTFIT_CATEGORIES: Array<{ value: OutfitCategory; label: string }> = [
  { value: 'formal', label: 'Formal' },
  { value: 'semiformal', label: 'Semiformal' },
  { value: 'casual', label: 'Casual' },
  { value: 'universidad', label: 'Universidad / Escuela' },
  { value: 'deportivo', label: 'Deportivo' },
  { value: 'elegante', label: 'Elegante' },
  { value: 'fiesta', label: 'Fiesta / Evento' },
  { value: 'viaje', label: 'Viaje' },
  { value: 'otros', label: 'Otros' },
];

/** Ocasiones del generador "¿Qué me pongo hoy?" */
export const GENERATOR_OCCASIONS: Array<{
  value: GeneratorOccasion;
  label: string;
}> = [
  { value: 'cualquiera', label: 'Cualquier ocasión' },
  { value: 'casual', label: 'Casual' },
  { value: 'universidad', label: 'Universidad' },
  { value: 'semiformal', label: 'Semiformal' },
  { value: 'formal', label: 'Formal' },
  { value: 'deportivo', label: 'Deportivo' },
  { value: 'fiesta', label: 'Fiesta' },
  { value: 'viaje', label: 'Viaje' },
];

/** Condiciones climáticas manuales (V1.0) */
export const WEATHER_CONDITIONS: Array<{
  value: WeatherCondition;
  label: string;
  hint: string;
}> = [
  { value: 'caluroso', label: 'Caluroso', hint: 'Prendas ligeras y frescas' },
  { value: 'templado', label: 'Templado', hint: 'Capas versátiles y cómodas' },
  { value: 'frio', label: 'Frío', hint: 'Capas abrigadoras y calzado cerrado' },
  { value: 'lluvioso', label: 'Lluvioso', hint: 'Capas protectoras y calzado resistente' },
];

/** Estados de limpieza */
export const CLEANLINESS_LABELS: Record<CleanlinessStatus, string> = {
  clean: 'Limpia',
  dirty: 'Sucia',
  laundry: 'En lavandería',
};

/** Pesos exactos del algoritmo de puntuación (suma = 100%) */
export const GENERATOR_SCORE_WEIGHTS = {
  occasion: 30,
  weather: 25,
  color: 20,
  availability: 15,
  recency: 10,
} as const;

/** Paleta de colores con metadatos para reglas de armonía cromática */
export const GARMENT_COLORS: GarmentColorOption[] = [
  { id: 'negro', label: 'Negro', hex: '#1D1D1F', isNeutral: true },
  { id: 'blanco', label: 'Blanco', hex: '#FFFFFF', isNeutral: true },
  { id: 'gris', label: 'Gris', hex: '#8E8E93', isNeutral: true },
  { id: 'beige', label: 'Beige', hex: '#D8C9B4', isNeutral: true },
  { id: 'cafe', label: 'Café', hex: '#7C5338', isNeutral: true },
  { id: 'azul-marino', label: 'Azul marino', hex: '#1E3A5F', isNeutral: true },
  { id: 'azul', label: 'Azul', hex: '#0071E3', isNeutral: false, hue: 210 },
  { id: 'celeste', label: 'Celeste', hex: '#64B5F6', isNeutral: false, hue: 205 },
  { id: 'rojo', label: 'Rojo', hex: '#D9383A', isNeutral: false, hue: 0 },
  { id: 'vino', label: 'Vino', hex: '#7B1E3A', isNeutral: false, hue: 345 },
  { id: 'verde', label: 'Verde', hex: '#2E7D32', isNeutral: false, hue: 125 },
  { id: 'verde-oliva', label: 'Verde oliva', hex: '#5E6B3E', isNeutral: true },
  { id: 'amarillo', label: 'Amarillo', hex: '#EAB308', isNeutral: false, hue: 48 },
  { id: 'naranja', label: 'Naranja', hex: '#EA580C', isNeutral: false, hue: 22 },
  { id: 'morado', label: 'Morado', hex: '#6D28D9', isNeutral: false, hue: 265 },
  { id: 'rosa', label: 'Rosa', hex: '#EC4899', isNeutral: false, hue: 330 },
];
