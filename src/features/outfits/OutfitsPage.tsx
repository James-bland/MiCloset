import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers, Sparkles } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { EmptyState } from '../../components/ui/EmptyState';
import { OUTFIT_CATEGORIES } from '../../utils/constants';
import type { OutfitCategory } from '../../types/domain';
import './OutfitsPage.css';

type OutfitScope = 'all' | 'favorites';

export function OutfitsPage() {
  const [scope, setScope] = useState<OutfitScope>('all');
  const [selectedCategory, setSelectedCategory] = useState<OutfitCategory | 'all'>(
    'all'
  );

  return (
    <div className="outfits-page">
      <PageHeader
        eyebrow="Combinaciones guardadas"
        title="Outfits"
        subtitle="Crea, edita, duplica y organiza tus conjuntos reutilizando prendas de tu clóset."
        actions={
          <SegmentedControl
            ariaLabel="Filtrar outfits por alcance"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'favorites', label: 'Favoritos' },
            ]}
          />
        }
      />

      {/* Filtro real por categoría de outfit */}
      <div className="outfit-category-scroll" role="group" aria-label="Categorías de outfits">
        <button
          type="button"
          className={`filter-chip ${selectedCategory === 'all' ? 'is-active' : ''}`}
          onClick={() => setSelectedCategory('all')}
        >
          Todas las categorías
        </button>
        {OUTFIT_CATEGORIES.map((category) => (
          <button
            key={category.value}
            type="button"
            className={`filter-chip ${
              selectedCategory === category.value ? 'is-active' : ''
            }`}
            onClick={() => setSelectedCategory(category.value)}
          >
            {category.label}
          </button>
        ))}
      </div>

      <EmptyState
        icon={<Layers size={24} />}
        title={
          scope === 'favorites'
            ? 'No tienes outfits marcados como favoritos'
            : 'Todavía no has creado ningún outfit'
        }
        description="En la Etapa 5 habilitarás el constructor de outfits para combinar prendas, guardar favoritos, duplicar conjuntos y consultar su historial."
        action={
          <>
            <Link to="/closet" className="btn btn-secondary btn-sm">
              Ver Mi clóset
            </Link>
            <Link to="/generator" className="btn btn-primary btn-sm">
              <Sparkles size={15} />
              Ir al generador
            </Link>
          </>
        }
      />
    </div>
  );
}
