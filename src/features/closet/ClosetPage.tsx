import { useState } from 'react';
import { Filter, RotateCcw, Search, Shirt, SlidersHorizontal } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  CLEANLINESS_LABELS,
  DEFAULT_CLOSET_CATEGORIES,
  GARMENT_COLORS,
} from '../../utils/constants';
import type { CategoryGroup, CleanlinessStatus } from '../../types/domain';
import './ClosetPage.css';

type SortOption = 'recent' | 'most_used';

export function ClosetPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<CategoryGroup | 'all'>('all');
  const [selectedColor, setSelectedColor] = useState<string>('all');
  const [selectedCleanliness, setSelectedCleanliness] = useState<
    CleanlinessStatus | 'all'
  >('all');
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedGroup !== 'all' ||
    selectedColor !== 'all' ||
    selectedCleanliness !== 'all' ||
    sortBy !== 'recent';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedGroup('all');
    setSelectedColor('all');
    setSelectedCleanliness('all');
    setSortBy('recent');
  };

  const activeCategory = DEFAULT_CLOSET_CATEGORIES.find(
    (c) => c.group === selectedGroup
  );

  return (
    <div className="closet-page">
      <PageHeader
        eyebrow="Inventario personal"
        title="Mi clóset"
        subtitle="Organiza tus prendas por categoría, color, marca y estado de limpieza."
      />

      {/* Barra de búsqueda y filtros funcionales */}
      <section className="closet-toolbar surface-card" aria-label="Filtros del clóset">
        <div className="search-field">
          <Search size={17} className="search-icon" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar prenda por nombre, marca o subcategoría..."
            aria-label="Buscar prendas"
          />
        </div>

        <div className="filter-chips-row" role="group" aria-label="Categorías">
          <button
            type="button"
            className={`filter-chip ${selectedGroup === 'all' ? 'is-active' : ''}`}
            onClick={() => setSelectedGroup('all')}
          >
            Todas
          </button>
          {DEFAULT_CLOSET_CATEGORIES.map((category) => (
            <button
              key={category.group}
              type="button"
              className={`filter-chip ${
                selectedGroup === category.group ? 'is-active' : ''
              }`}
              onClick={() => setSelectedGroup(category.group)}
            >
              {category.name}
            </button>
          ))}
        </div>

        <div className="filter-selects-row">
          <label className="select-pill">
            <Filter size={14} aria-hidden="true" />
            <select
              value={selectedColor}
              onChange={(e) => setSelectedColor(e.target.value)}
              aria-label="Filtrar por color"
            >
              <option value="all">Todos los colores</option>
              {GARMENT_COLORS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="select-pill">
            <select
              value={selectedCleanliness}
              onChange={(e) =>
                setSelectedCleanliness(e.target.value as CleanlinessStatus | 'all')
              }
              aria-label="Filtrar por estado de limpieza"
            >
              <option value="all">Cualquier limpieza</option>
              {(Object.keys(CLEANLINESS_LABELS) as CleanlinessStatus[]).map((key) => (
                <option key={key} value={key}>
                  {CLEANLINESS_LABELS[key]}
                </option>
              ))}
            </select>
          </label>

          <label className="select-pill">
            <SlidersHorizontal size={14} aria-hidden="true" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Ordenar prendas"
            >
              <option value="recent">Más recientes</option>
              <option value="most_used">Mayor frecuencia de uso</option>
            </select>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={resetFilters}
            >
              <RotateCcw size={14} />
              Limpiar filtros
            </button>
          )}
        </div>
      </section>

      {/* Subcategorías disponibles según filtro activo */}
      <section className="subcategories-strip" aria-label="Subcategorías configuradas">
        {(activeCategory ? [activeCategory] : DEFAULT_CLOSET_CATEGORIES).map((cat) => (
          <div key={cat.group} className="subcategory-group-card surface-card">
            <h3>{cat.name}</h3>
            <div className="subcategory-tags">
              {cat.subcategories.map((sub) => (
                <span key={sub} className="subcategory-tag">
                  {sub}
                </span>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* Estado vacío real */}
      <EmptyState
        icon={<Shirt size={24} />}
        title={
          hasActiveFilters
            ? 'No hay prendas que coincidan con estos filtros'
            : 'Aún no tienes prendas registradas'
        }
        description={
          hasActiveFilters
            ? 'Todavía no hay prendas guardadas en tu clóset. Puedes limpiar los filtros para ver la vista general.'
            : 'En la Etapa 3 conectaremos tu perfil en Supabase y en la Etapa 4 podrás agregar prendas con cámara o galería y categorías personalizadas.'
        }
        action={
          hasActiveFilters ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={resetFilters}
            >
              Restablecer filtros
            </button>
          ) : undefined
        }
      />
    </div>
  );
}
