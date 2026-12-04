import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Image as ImageIcon,
  Loader2,
  Search,
  Shirt,
  X,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { CLEANLINESS_LABELS, OUTFIT_CATEGORIES } from '../../utils/constants';
import type { Category, Garment, Outfit, OutfitCategory } from '../../types/domain';
import type { OutfitFormPayload } from '../../services/outfitService';
import './OutfitFormModal.css';

interface OutfitFormModalProps {
  open: boolean;
  garments: Garment[];
  categories: Category[];
  existingOutfits: Outfit[];
  editingOutfit: Outfit | null;
  onClose: () => void;
  onSubmit: (payload: OutfitFormPayload) => Promise<void>;
}

export function OutfitFormModal({
  open,
  garments,
  categories,
  existingOutfits,
  editingOutfit,
  onClose,
  onSubmit,
}: OutfitFormModalProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<OutfitCategory>('casual');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>('');
  const [removeCustomPhoto, setRemoveCustomPhoto] = useState(false);

  // Filtros internos del selector de prendas
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerCategoryId, setPickerCategoryId] = useState<string>('all');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    setError(null);
    setPickerSearch('');
    setPickerCategoryId('all');
    setPhotoFile(null);
    setRemoveCustomPhoto(false);

    if (editingOutfit) {
      setName(editingOutfit.name);
      setCategory(editingOutfit.category);
      setDescription(editingOutfit.description ?? '');
      const liveIds = (editingOutfit.items ?? [])
        .map((i) => i.garment_id)
        .filter((id): id is string => Boolean(id));
      setSelectedIds(liveIds);
      setPhotoPreviewUrl(editingOutfit.image_url ?? '');
    } else {
      setName('');
      setCategory('casual');
      setDescription('');
      setSelectedIds([]);
      setPhotoPreviewUrl('');
    }
  }, [open, editingOutfit]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const filteredGarments = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return garments.filter((g) => {
      if (pickerCategoryId !== 'all' && g.category_id !== pickerCategoryId) {
        return false;
      }
      if (q) {
        const text = `${g.name} ${g.subcategory} ${g.brand ?? ''}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [garments, pickerCategoryId, pickerSearch]);

  const selectedGarments = useMemo(() => {
    const map = new Map(garments.map((g) => [g.id, g]));
    return selectedIds
      .map((id) => map.get(id))
      .filter((g): g is Garment => Boolean(g));
  }, [garments, selectedIds]);

  const toggleGarment = (garmentId: string) => {
    setSelectedIds((prev) =>
      prev.includes(garmentId)
        ? prev.filter((id) => id !== garmentId)
        : [...prev, garmentId]
    );
    setError(null);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Selecciona una imagen válida para la portada del outfit.');
      return;
    }

    if (photoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setRemoveCustomPhoto(false);
    setError(null);
  };

  const handleClearPhoto = () => {
    if (photoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoFile(null);
    setPhotoPreviewUrl('');
    setRemoveCustomPhoto(true);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Escribe un nombre para el outfit (mínimo 2 caracteres).');
      return;
    }

    if (selectedGarments.length === 0) {
      setError('Selecciona al menos una prenda de tu clóset para crear el outfit.');
      return;
    }

    const duplicate = existingOutfits.find(
      (o) =>
        o.id !== editingOutfit?.id &&
        o.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      setError('Ya existe un outfit con ese nombre. Elige uno distinto.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        category,
        description,
        selectedGarments,
        photoFile,
        removeCustomPhoto,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo guardar el outfit.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={editingOutfit ? 'Editar outfit' : 'Crear nuevo outfit'}
      subtitle="Combina prendas de tu clóset. Si no subes foto, generaremos un collage automático."
      size="lg"
    >
      <form className="outfit-form" onSubmit={(e) => void handleSubmit(e)}>
        {error && (
          <div className="form-alert" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        {/* Datos principales */}
        <div className="form-row-2">
          <div className="form-field">
            <label htmlFor="outfit-name">Nombre del outfit *</label>
            <input
              id="outfit-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Look oficina minimalista, Casual fin de semana..."
              maxLength={80}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="outfit-category">Categoría *</label>
            <select
              id="outfit-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as OutfitCategory)}
            >
              {OUTFIT_CATEGORIES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="outfit-description">Descripción (opcional)</label>
          <textarea
            id="outfit-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Notas de estilo, ocasión ideal o accesorios recomendados..."
            maxLength={240}
          />
        </div>

        {/* Fotografía opcional del outfit */}
        <div className="outfit-photo-row">
          <div className="outfit-photo-meta">
            <strong>Fotografía del outfit (opcional)</strong>
            <span>
              Si prefieres, deja esto vacío y mostraremos un collage visual con tus
              prendas.
            </span>
          </div>

          <div className="outfit-photo-controls">
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only-input"
              onChange={handleFileChange}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              className="sr-only-input"
              onChange={handleFileChange}
            />
            {photoPreviewUrl && (
              <div className="outfit-mini-preview">
                <img src={photoPreviewUrl} alt="Portada del outfit" />
                <button
                  type="button"
                  className="mini-remove-btn"
                  aria-label="Usar collage automático"
                  onClick={handleClearPhoto}
                >
                  <X size={13} />
                </button>
              </div>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isSubmitting}
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera size={15} />
              Foto
            </button>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              disabled={isSubmitting}
              onClick={() => galleryInputRef.current?.click()}
            >
              <ImageIcon size={15} />
              Galería
            </button>
          </div>
        </div>

        {/* Selector de prendas del clóset */}
        <div className="picker-section">
          <div className="picker-header">
            <div>
              <h3>Prendas del outfit *</h3>
              <span>
                {selectedGarments.length}{' '}
                {selectedGarments.length === 1
                  ? 'prenda seleccionada'
                  : 'prendas seleccionadas'}
              </span>
            </div>
          </div>

          {/* Resumen rápido de seleccionadas */}
          {selectedGarments.length > 0 && (
            <div className="selected-strip">
              {selectedGarments.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="selected-garment-chip"
                  onClick={() => toggleGarment(g.id)}
                  title="Quitar del outfit"
                >
                  {g.image_url && <img src={g.image_url} alt="" />}
                  <span>{g.name}</span>
                  <X size={13} />
                </button>
              ))}
            </div>
          )}

          {/* Filtros del selector */}
          <div className="picker-filters">
            <div className="search-field picker-search">
              <Search size={15} className="search-icon" />
              <input
                type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Buscar prenda en tu clóset..."
              />
            </div>

            <div className="picker-cat-pills">
              <button
                type="button"
                className={`filter-chip ${pickerCategoryId === 'all' ? 'is-active' : ''}`}
                onClick={() => setPickerCategoryId('all')}
              >
                Todas
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`filter-chip ${
                    pickerCategoryId === cat.id ? 'is-active' : ''
                  }`}
                  onClick={() => setPickerCategoryId(cat.id)}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {garments.length === 0 ? (
            <div className="picker-empty">
              <Shirt size={22} />
              <p>
                Primero registra prendas en <strong>Mi clóset</strong> para poder
                combinarlas en un outfit.
              </p>
            </div>
          ) : filteredGarments.length === 0 ? (
            <div className="picker-empty">
              <p>Ninguna prenda coincide con la búsqueda.</p>
            </div>
          ) : (
            <div className="picker-grid">
              {filteredGarments.map((garment) => {
                const isSelected = selectedIds.includes(garment.id);
                return (
                  <button
                    key={garment.id}
                    type="button"
                    className={`picker-card ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => toggleGarment(garment.id)}
                  >
                    <div className="picker-card-media">
                      {garment.image_url ? (
                        <img src={garment.image_url} alt={garment.name} loading="lazy" />
                      ) : (
                        <div className="picker-card-fallback">
                          <Shirt size={20} />
                        </div>
                      )}
                      <span className="picker-check">
                        {isSelected && <Check size={13} strokeWidth={3} />}
                      </span>
                    </div>
                    <div className="picker-card-copy">
                      <strong>{garment.name}</strong>
                      <span>
                        {garment.subcategory} ·{' '}
                        {CLEANLINESS_LABELS[garment.cleanliness_status]}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting || garments.length === 0}
          >
            {isSubmitting ? (
              <>
                <Loader2 size={16} className="spin" />
                Guardando outfit...
              </>
            ) : editingOutfit ? (
              'Guardar cambios'
            ) : (
              'Crear outfit'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
