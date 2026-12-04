import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Filter,
  FolderPlus,
  Plus,
  RotateCcw,
  Search,
  Shirt,
  SlidersHorizontal,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { Toast, type ToastMessage } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import {
  addSubcategoryToCategory,
  createCustomCategory,
  createGarment,
  deleteGarment,
  fetchUserCategories,
  fetchUserGarments,
  updateGarment,
  updateGarmentCleanliness,
  type GarmentFormPayload,
} from '../../services/closetService';
import { CLEANLINESS_LABELS, GARMENT_COLORS } from '../../utils/constants';
import type {
  Category,
  CategoryGroup,
  CleanlinessStatus,
  Garment,
} from '../../types/domain';
import { GarmentFormModal } from './GarmentFormModal';
import { GarmentDetailModal } from './GarmentDetailModal';
import { CustomCategoryModal } from './CustomCategoryModal';
import './ClosetPage.css';

type SortOption = 'newest' | 'oldest' | 'most_used' | 'least_used';

export function ClosetPage() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';

  const [categories, setCategories] = useState<Category[]>([]);
  const [garments, setGarments] = useState<Garment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filtros y ordenamiento
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedColor, setSelectedColor] = useState<string>('all');
  const [selectedCleanliness, setSelectedCleanliness] = useState<
    CleanlinessStatus | 'all'
  >('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  // Modales y notificaciones
  const [formOpen, setFormOpen] = useState(false);
  const [editingGarment, setEditingGarment] = useState<Garment | null>(null);
  const [detailGarment, setDetailGarment] = useState<Garment | null>(null);
  const [customCategoryOpen, setCustomCategoryOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const loadClosetData = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [fetchedCategories, fetchedGarments] = await Promise.all([
        fetchUserCategories(userId),
        fetchUserGarments(userId),
      ]);
      setCategories(fetchedCategories);
      setGarments(fetchedGarments);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar tu clóset. Intenta de nuevo.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadClosetData();
  }, [loadClosetData]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCategoryId !== 'all' ||
    selectedColor !== 'all' ||
    selectedCleanliness !== 'all' ||
    sortBy !== 'newest';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategoryId('all');
    setSelectedColor('all');
    setSelectedCleanliness('all');
    setSortBy('newest');
  };

  const filteredGarments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matches = garments.filter((item) => {
      if (
        selectedCategoryId !== 'all' &&
        item.category_id !== selectedCategoryId
      ) {
        return false;
      }
      if (selectedColor !== 'all' && item.color !== selectedColor) {
        return false;
      }
      if (
        selectedCleanliness !== 'all' &&
        item.cleanliness_status !== selectedCleanliness
      ) {
        return false;
      }
      if (query) {
        const haystack = [
          item.name,
          item.category_name,
          item.subcategory,
          item.brand ?? '',
          item.description ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    return [...matches].sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sortBy === 'oldest') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortBy === 'most_used') {
        return b.usage_count - a.usage_count;
      }
      return a.usage_count - b.usage_count;
    });
  }, [
    garments,
    searchQuery,
    selectedCategoryId,
    selectedColor,
    selectedCleanliness,
    sortBy,
  ]);

  const handleSaveGarment = async (payload: GarmentFormPayload) => {
    if (!userId) return;

    if (editingGarment) {
      const updated = await updateGarment(userId, editingGarment, payload);
      setGarments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setDetailGarment((prev) => (prev?.id === updated.id ? updated : prev));
      setEditingGarment(null);
      showToast('success', `Prenda "${updated.name}" actualizada.`);
    } else {
      const created = await createGarment(userId, payload);
      setGarments((prev) => [created, ...prev]);
      showToast('success', `Prenda "${created.name}" guardada en tu clóset.`);
    }
  };

  const handleDeleteGarment = async (garment: Garment) => {
    try {
      await deleteGarment(garment);
      setGarments((prev) => prev.filter((item) => item.id !== garment.id));
      showToast('success', `Prenda "${garment.name}" eliminada.`);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo eliminar la prenda.'
      );
      throw err;
    }
  };

  const handleQuickCleanliness = async (
    garment: Garment,
    nextStatus: CleanlinessStatus
  ) => {
    if (!userId) return;
    try {
      const updated = await updateGarmentCleanliness(userId, garment, nextStatus);
      setGarments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setDetailGarment((prev) => (prev?.id === updated.id ? updated : prev));
      showToast(
        'success',
        `"${updated.name}" marcada como ${CLEANLINESS_LABELS[nextStatus].toLowerCase()}.`
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el estado de limpieza.'
      );
    }
  };

  const handleCreateCustomCategory = async (input: {
    name: string;
    groupKey: CategoryGroup;
    subcategories: string[];
  }): Promise<Category> => {
    if (!userId) throw new Error('Sesión no activa.');
    const created = await createCustomCategory(userId, input);
    setCategories((prev) => [...prev, created]);
    showToast('success', `Categoría "${created.name}" creada.`);
    return created;
  };

  const handleAddSubcategory = async (
    category: Category,
    subcategoryName: string
  ): Promise<Category> => {
    const updated = await addSubcategoryToCategory(category, subcategoryName);
    setCategories((prev) =>
      prev.map((cat) => (cat.id === updated.id ? updated : cat))
    );
    showToast('success', `Subcategoría "${subcategoryName}" agregada.`);
    return updated;
  };

  return (
    <div className="closet-page">
      <PageHeader
        eyebrow={`Inventario personal · ${garments.length} ${
          garments.length === 1 ? 'prenda' : 'prendas'
        }`}
        title="Mi clóset"
        subtitle="Registra tus prendas con fotografía, organízalas por categorías y controla su estado de limpieza."
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setCustomCategoryOpen(true)}
            >
              <FolderPlus size={16} />
              Categoría
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setEditingGarment(null);
                setFormOpen(true);
              }}
            >
              <Plus size={16} />
              Agregar prenda
            </button>
          </>
        }
      />

      {/* Barra de búsqueda y filtros */}
      <section className="closet-toolbar surface-card" aria-label="Filtros del clóset">
        <div className="search-field">
          <Search size={17} className="search-icon" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar prenda por nombre, marca, subcategoría..."
            aria-label="Buscar prendas"
          />
        </div>

        <div className="filter-chips-row" role="group" aria-label="Categorías">
          <button
            type="button"
            className={`filter-chip ${selectedCategoryId === 'all' ? 'is-active' : ''}`}
            onClick={() => setSelectedCategoryId('all')}
          >
            Todas ({garments.length})
          </button>
          {categories.map((category) => {
            const count = garments.filter((g) => g.category_id === category.id).length;
            return (
              <button
                key={category.id}
                type="button"
                className={`filter-chip ${
                  selectedCategoryId === category.id ? 'is-active' : ''
                }`}
                onClick={() => setSelectedCategoryId(category.id)}
              >
                {category.name} ({count})
              </button>
            );
          })}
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
              <option value="newest">Más recientes</option>
              <option value="oldest">Más antiguas</option>
              <option value="most_used">Más utilizadas</option>
              <option value="least_used">Menos utilizadas</option>
            </select>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={resetFilters}
            >
              <RotateCcw size={14} />
              Limpiar
            </button>
          )}
        </div>
      </section>

      {/* Estados de carga, error, vacío o cuadrícula visual de prendas */}
      {isLoading ? (
        <LoadingSkeleton cardCount={6} />
      ) : loadError ? (
        <EmptyState
          icon={<Shirt size={24} />}
          title="No se pudo cargar tu clóset"
          description={loadError}
          action={
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void loadClosetData()}
            >
              Reintentar
            </button>
          }
        />
      ) : garments.length === 0 ? (
        <EmptyState
          icon={<Shirt size={24} />}
          title="Tu clóset está listo para tu primera prenda"
          description="Toma una fotografía con tu cámara o elige una desde tu galería para empezar a construir tu clóset digital."
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingGarment(null);
                setFormOpen(true);
              }}
            >
              <Plus size={16} />
              Agregar mi primera prenda
            </button>
          }
        />
      ) : filteredGarments.length === 0 ? (
        <EmptyState
          icon={<Search size={24} />}
          title="No encontramos prendas con estos filtros"
          description="Prueba ajustando la búsqueda o limpia los filtros activos para ver todo tu clóset."
          action={
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={resetFilters}
            >
              Limpiar filtros
            </button>
          }
        />
      ) : (
        <section className="garments-grid" aria-label="Lista de prendas">
          {filteredGarments.map((garment) => {
            const colorInfo = GARMENT_COLORS.find((c) => c.id === garment.color);
            return (
              <article key={garment.id} className="garment-card surface-card">
                <button
                  type="button"
                  className="garment-card-trigger"
                  onClick={() => setDetailGarment(garment)}
                >
                  <div className="garment-card-media">
                    {garment.image_url ? (
                      <img
                        src={garment.image_url}
                        alt={garment.name}
                        loading="lazy"
                      />
                    ) : (
                      <div className="garment-card-fallback">
                        <Shirt size={26} />
                      </div>
                    )}
                    <span
                      className={`cleanliness-pill pill-${garment.cleanliness_status}`}
                    >
                      {CLEANLINESS_LABELS[garment.cleanliness_status]}
                    </span>
                  </div>

                  <div className="garment-card-body">
                    <h3 className="garment-card-title">{garment.name}</h3>
                    <p className="garment-card-sub">
                      {garment.subcategory}
                      {garment.brand ? ` · ${garment.brand}` : ''}
                    </p>
                    <div className="garment-card-footer">
                      <span className="garment-color-chip">
                        <span
                          className="garment-color-dot"
                          style={{ backgroundColor: colorInfo?.hex ?? '#8E8E93' }}
                        />
                        {colorInfo?.label ?? garment.color}
                      </span>
                      <span className="garment-usage-chip">
                        {garment.usage_count}{' '}
                        {garment.usage_count === 1 ? 'uso' : 'usos'}
                      </span>
                    </div>
                  </div>
                </button>
              </article>
            );
          })}
        </section>
      )}

      {/* Modales */}
      <GarmentFormModal
        open={formOpen}
        categories={categories}
        existingGarments={garments}
        editingGarment={editingGarment}
        onClose={() => {
          setFormOpen(false);
          setEditingGarment(null);
        }}
        onSubmit={handleSaveGarment}
        onAddSubcategory={handleAddSubcategory}
        onOpenCustomCategory={() => setCustomCategoryOpen(true)}
      />

      <GarmentDetailModal
        garment={detailGarment}
        onClose={() => setDetailGarment(null)}
        onEdit={(garment) => {
          setDetailGarment(null);
          setEditingGarment(garment);
          setFormOpen(true);
        }}
        onDelete={handleDeleteGarment}
        onChangeCleanliness={handleQuickCleanliness}
      />

      <CustomCategoryModal
        open={customCategoryOpen}
        onClose={() => setCustomCategoryOpen(false)}
        onSave={handleCreateCustomCategory}
      />

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
