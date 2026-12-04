import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Layers, Plus, Search, Shirt } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { Toast, type ToastMessage } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import {
  fetchUserCategories,
  fetchUserGarments,
} from '../../services/closetService';
import {
  createOutfit,
  deleteOutfit,
  duplicateOutfit,
  fetchUserOutfits,
  toggleOutfitFavorite,
  updateOutfit,
  type OutfitFormPayload,
} from '../../services/outfitService';
import { registerUsage } from '../../services/usageService';
import { OUTFIT_CATEGORIES } from '../../utils/constants';
import type { Category, Garment, Outfit, OutfitCategory } from '../../types/domain';
import { OutfitCollage } from './OutfitCollage';
import { OutfitFormModal } from './OutfitFormModal';
import { OutfitDetailModal } from './OutfitDetailModal';
import { RegisterUsageModal } from '../usage/RegisterUsageModal';
import './OutfitsPage.css';

type OutfitScope = 'all' | 'favorites';

export function OutfitsPage() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';

  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [garments, setGarments] = useState<Garment[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [scope, setScope] = useState<OutfitScope>('all');
  const [selectedCategory, setSelectedCategory] = useState<OutfitCategory | 'all'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingOutfit, setEditingOutfit] = useState<Outfit | null>(null);
  const [detailOutfit, setDetailOutfit] = useState<Outfit | null>(null);
  const [usageOutfit, setUsageOutfit] = useState<Outfit | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const loadData = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [fetchedCategories, fetchedGarments] = await Promise.all([
        fetchUserCategories(userId),
        fetchUserGarments(userId),
      ]);
      const fetchedOutfits = await fetchUserOutfits(userId, fetchedGarments);
      setCategories(fetchedCategories);
      setGarments(fetchedGarments);
      setOutfits(fetchedOutfits);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'No se pudieron cargar tus outfits.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredOutfits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return outfits.filter((outfit) => {
      if (scope === 'favorites' && !outfit.is_favorite) return false;
      if (selectedCategory !== 'all' && outfit.category !== selectedCategory) {
        return false;
      }
      if (q) {
        const garmentNames = (outfit.items ?? []).map((i) => i.name).join(' ');
        const haystack =
          `${outfit.name} ${outfit.description ?? ''} ${garmentNames}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [outfits, scope, selectedCategory, searchQuery]);

  const handleSaveOutfit = async (payload: OutfitFormPayload) => {
    if (!userId) return;

    if (editingOutfit) {
      const updated = await updateOutfit(userId, editingOutfit, payload);
      setOutfits((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setDetailOutfit((prev) => (prev?.id === updated.id ? updated : prev));
      setEditingOutfit(null);
      showToast('success', `Outfit "${updated.name}" actualizado.`);
    } else {
      const created = await createOutfit(userId, payload);
      setOutfits((prev) => [created, ...prev]);
      showToast('success', `Outfit "${created.name}" creado.`);
    }
  };

  const handleDuplicate = async (source: Outfit) => {
    if (!userId) return;
    try {
      const copy = await duplicateOutfit(userId, source, outfits);
      setOutfits((prev) => [copy, ...prev]);
      showToast('success', `Outfit duplicado como "${copy.name}".`);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo duplicar el outfit.'
      );
    }
  };

  const handleDelete = async (target: Outfit) => {
    try {
      await deleteOutfit(target);
      setOutfits((prev) => prev.filter((o) => o.id !== target.id));
      showToast('success', `Outfit "${target.name}" eliminado.`);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo eliminar el outfit.'
      );
      throw err;
    }
  };

  const handleToggleFavorite = async (target: Outfit) => {
    if (!userId) return;
    try {
      const nextFav = await toggleOutfitFavorite(
        userId,
        target.id,
        Boolean(target.is_favorite)
      );
      setOutfits((prev) =>
        prev.map((o) => (o.id === target.id ? { ...o, is_favorite: nextFav } : o))
      );
      setDetailOutfit((prev) =>
        prev?.id === target.id ? { ...prev, is_favorite: nextFav } : prev
      );
      showToast(
        'success',
        nextFav
          ? `"${target.name}" agregado a favoritos.`
          : `"${target.name}" quitado de favoritos.`
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo actualizar favoritos.'
      );
    }
  };

  return (
    <div className="outfits-page">
      <PageHeader
        eyebrow={`Combinaciones guardadas · ${outfits.length}`}
        title="Outfits"
        subtitle="Combina prendas de tu clóset, guarda favoritos, duplica conjuntos y consulta su historial."
        actions={
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditingOutfit(null);
              setFormOpen(true);
            }}
          >
            <Plus size={16} />
            Crear outfit
          </button>
        }
      />

      {/* Controles y filtros */}
      <section className="outfits-toolbar surface-card" aria-label="Filtros de outfits">
        <div className="outfits-toolbar-top">
          <div className="search-field outfits-search">
            <Search size={17} className="search-icon" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar outfit por nombre, nota o prenda..."
              aria-label="Buscar outfits"
            />
          </div>

          <SegmentedControl
            ariaLabel="Alcance de outfits"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'all', label: `Todos (${outfits.length})` },
              {
                value: 'favorites',
                label: `Favoritos (${outfits.filter((o) => o.is_favorite).length})`,
              },
            ]}
          />
        </div>

        <div
          className="outfit-category-scroll"
          role="group"
          aria-label="Categorías de outfits"
        >
          <button
            type="button"
            className={`filter-chip ${selectedCategory === 'all' ? 'is-active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            Todas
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
      </section>

      {/* Contenido */}
      {isLoading ? (
        <LoadingSkeleton cardCount={4} />
      ) : loadError ? (
        <EmptyState
          icon={<Layers size={24} />}
          title="No se pudieron cargar tus outfits"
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
      ) : outfits.length === 0 ? (
        <EmptyState
          icon={<Layers size={24} />}
          title={
            garments.length === 0
              ? 'Primero registra prendas en Mi clóset'
              : 'Todavía no has creado ningún outfit'
          }
          description={
            garments.length === 0
              ? 'Agrega algunas prendas en tu clóset para combinarlas en outfits reutilizables.'
              : 'Combina las prendas de tu clóset para organizar tus looks por ocasión y llevar su historial de uso.'
          }
          action={
            garments.length === 0 ? (
              <Link to="/closet" className="btn btn-primary">
                <Shirt size={16} />
                Ir a Mi clóset
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setEditingOutfit(null);
                  setFormOpen(true);
                }}
              >
                <Plus size={16} />
                Crear mi primer outfit
              </button>
            )
          }
        />
      ) : filteredOutfits.length === 0 ? (
        <EmptyState
          icon={<Search size={24} />}
          title={
            scope === 'favorites'
              ? 'No tienes outfits favoritos en esta vista'
              : 'Ningún outfit coincide con estos filtros'
          }
          description="Prueba limpiando los filtros o marcando tus combinaciones preferidas con el corazón."
          action={
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setScope('all');
                setSelectedCategory('all');
                setSearchQuery('');
              }}
            >
              Ver todos los outfits
            </button>
          }
        />
      ) : (
        <section className="outfits-grid" aria-label="Listado de outfits">
          {filteredOutfits.map((outfit) => {
            const catLabel =
              OUTFIT_CATEGORIES.find((c) => c.value === outfit.category)?.label ??
              outfit.category;
            const items = outfit.items ?? [];
            return (
              <article key={outfit.id} className="outfit-card surface-card">
                <div className="outfit-card-media-wrap">
                  <button
                    type="button"
                    className="outfit-card-media-btn"
                    onClick={() => setDetailOutfit(outfit)}
                    aria-label={`Ver detalle de ${outfit.name}`}
                  >
                    <OutfitCollage
                      name={outfit.name}
                      customImageUrl={outfit.image_url}
                      items={items}
                    />
                  </button>
                  <button
                    type="button"
                    className={`outfit-card-fav ${outfit.is_favorite ? 'is-favorite' : ''}`}
                    aria-label={
                      outfit.is_favorite
                        ? `Quitar ${outfit.name} de favoritos`
                        : `Marcar ${outfit.name} como favorito`
                    }
                    onClick={() => void handleToggleFavorite(outfit)}
                  >
                    <Heart
                      size={16}
                      fill={outfit.is_favorite ? 'currentColor' : 'none'}
                    />
                  </button>
                  <span className="outfit-cat-badge">{catLabel}</span>
                </div>

                <button
                  type="button"
                  className="outfit-card-body"
                  onClick={() => setDetailOutfit(outfit)}
                >
                  <h3>{outfit.name}</h3>
                  <p className="outfit-card-meta">
                    {items.length} {items.length === 1 ? 'prenda' : 'prendas'} ·{' '}
                    {outfit.usage_count}{' '}
                    {outfit.usage_count === 1 ? 'uso' : 'usos'}
                  </p>
                </button>
              </article>
            );
          })}
        </section>
      )}

      {/* Modales */}
      <OutfitFormModal
        open={formOpen}
        garments={garments}
        categories={categories}
        existingOutfits={outfits}
        editingOutfit={editingOutfit}
        onClose={() => {
          setFormOpen(false);
          setEditingOutfit(null);
        }}
        onSubmit={handleSaveOutfit}
      />

      <OutfitDetailModal
        outfit={detailOutfit}
        userId={userId}
        onClose={() => setDetailOutfit(null)}
        onEdit={(target) => {
          setDetailOutfit(null);
          setEditingOutfit(target);
          setFormOpen(true);
        }}
        onDuplicate={handleDuplicate}
        onDelete={handleDelete}
        onToggleFavorite={handleToggleFavorite}
        onRegisterUsage={(target) => {
          setDetailOutfit(null);
          setUsageOutfit(target);
        }}
      />

      <RegisterUsageModal
        open={Boolean(usageOutfit)}
        preselectedOutfit={usageOutfit}
        onClose={() => setUsageOutfit(null)}
        onConfirm={async (params) => {
          if (!userId) return;
          await registerUsage(userId, params);
          await loadData();
          showToast(
            'success',
            params.markGarmentsDirty
              ? `Uso de "${params.outfitName}" registrado y prendas marcadas como sucias.`
              : `Uso de "${params.outfitName}" registrado.`
          );
        }}
      />

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
