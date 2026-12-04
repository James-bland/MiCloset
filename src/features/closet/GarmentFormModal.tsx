import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { CLEANLINESS_LABELS, GARMENT_COLORS } from '../../utils/constants';
import { formatFileSize } from '../../utils/imageOptimizer';
import {
  removeGarmentBackground,
  type BackgroundRemovalProgress,
} from '../../utils/backgroundRemover';
import type { Category, CleanlinessStatus, Garment } from '../../types/domain';
import type { GarmentFormPayload } from '../../services/closetService';
import './GarmentFormModal.css';

interface GarmentFormModalProps {
  open: boolean;
  categories: Category[];
  existingGarments: Garment[];
  editingGarment: Garment | null;
  onClose: () => void;
  onSubmit: (payload: GarmentFormPayload) => Promise<void>;
  onAddSubcategory: (category: Category, name: string) => Promise<Category>;
  onOpenCustomCategory: () => void;
}

export function GarmentFormModal({
  open,
  categories,
  existingGarments,
  editingGarment,
  onClose,
  onSubmit,
  onAddSubcategory,
  onOpenCustomCategory,
}: GarmentFormModalProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [color, setColor] = useState<string>(GARMENT_COLORS[0].id);
  const [brand, setBrand] = useState('');
  const [description, setDescription] = useState('');
  const [cleanlinessStatus, setCleanlinessStatus] =
    useState<CleanlinessStatus>('clean');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [originalPhotoFile, setOriginalPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>('');
  const [isBgRemoved, setIsBgRemoved] = useState(false);
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [bgProgress, setBgProgress] = useState<BackgroundRemovalProgress | null>(
    null
  );

  // Agregar subcategoría inline
  const [showNewSubInput, setShowNewSubInput] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [isAddingSub, setIsAddingSub] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inicializar valores cuando se abre el modal
  useEffect(() => {
    if (!open) return;

    setError(null);
    setShowNewSubInput(false);
    setNewSubName('');
    setPhotoFile(null);
    setOriginalPhotoFile(null);
    setIsBgRemoved(false);
    setIsRemovingBg(false);
    setBgProgress(null);

    if (editingGarment) {
      setName(editingGarment.name);
      const matchedCat =
        categories.find((c) => c.id === editingGarment.category_id) ??
        categories.find((c) => c.name === editingGarment.category_name) ??
        categories[0];
      setCategoryId(matchedCat?.id ?? '');
      setSubcategory(editingGarment.subcategory);
      setColor(editingGarment.color);
      setBrand(editingGarment.brand ?? '');
      setDescription(editingGarment.description ?? '');
      setCleanlinessStatus(editingGarment.cleanliness_status);
      setPhotoPreviewUrl(editingGarment.image_url ?? '');
    } else {
      const firstCat = categories[0];
      setName('');
      setCategoryId(firstCat?.id ?? '');
      setSubcategory(firstCat?.subcategories[0] ?? '');
      setColor(GARMENT_COLORS[0].id);
      setBrand('');
      setDescription('');
      setCleanlinessStatus('clean');
      setPhotoPreviewUrl('');
    }
  }, [open, editingGarment, categories]);

  // Limpiar objectURL temporal cuando cambia o desmonta
  useEffect(() => {
    return () => {
      if (photoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const selectedCategory =
    categories.find((c) => c.id === categoryId) ?? categories[0] ?? null;

  const handleCategoryChange = (nextId: string) => {
    setCategoryId(nextId);
    const cat = categories.find((c) => c.id === nextId);
    if (cat && cat.subcategories.length > 0) {
      setSubcategory(cat.subcategories[0]);
    } else {
      setSubcategory('');
    }
    setShowNewSubInput(false);
  };

  const handleFileSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Selecciona una imagen válida (JPG, PNG o WebP).');
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setError('La imagen supera los 20 MB. Elige una fotografía más ligera.');
      return;
    }

    setError(null);
    if (photoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoFile(file);
    setOriginalPhotoFile(file);
    setIsBgRemoved(false);
    setBgProgress(null);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemoveBackground = async () => {
    const source: File | string | null =
      originalPhotoFile ?? photoFile ?? (editingGarment?.image_url || null);
    if (!source || isRemovingBg || isSubmitting) return;

    setError(null);
    setIsRemovingBg(true);
    setBgProgress({ percent: 5, label: 'Preparando fotografía...' });

    try {
      const cutoutFile = await removeGarmentBackground(source, (progress) => {
        setBgProgress(progress);
      });

      if (photoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
      setPhotoFile(cutoutFile);
      setIsBgRemoved(true);
      setPhotoPreviewUrl(URL.createObjectURL(cutoutFile));
    } catch (err) {
      setError(
        err instanceof Error
          ? `No se pudo quitar el fondo: ${err.message}`
          : 'No se pudo quitar el fondo. Puedes guardar la foto original.'
      );
    } finally {
      setIsRemovingBg(false);
      setBgProgress(null);
    }
  };

  const handleRestoreOriginal = () => {
    if (isRemovingBg || isSubmitting) return;
    if (photoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreviewUrl);
    }

    if (originalPhotoFile) {
      setPhotoFile(originalPhotoFile);
      setPhotoPreviewUrl(URL.createObjectURL(originalPhotoFile));
    } else if (editingGarment?.image_url) {
      setPhotoFile(null);
      setPhotoPreviewUrl(editingGarment.image_url);
    }
    setIsBgRemoved(false);
  };

  const handleCreateSubcategory = async () => {
    if (!selectedCategory) return;
    const trimmed = newSubName.trim();
    if (trimmed.length < 2) {
      setError('Escribe al menos 2 caracteres para la nueva subcategoría.');
      return;
    }

    setIsAddingSub(true);
    setError(null);
    try {
      const updated = await onAddSubcategory(selectedCategory, trimmed);
      setSubcategory(trimmed);
      setNewSubName('');
      setShowNewSubInput(false);
      setCategoryId(updated.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo agregar la subcategoría.'
      );
    } finally {
      setIsAddingSub(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Escribe un nombre para la prenda (mínimo 2 caracteres).');
      return;
    }

    if (!editingGarment && !photoFile) {
      setError('Toma o selecciona una fotografía de la prenda.');
      return;
    }

    if (!selectedCategory) {
      setError('Selecciona una categoría válida.');
      return;
    }

    if (!subcategory.trim()) {
      setError('Selecciona o agrega una subcategoría.');
      return;
    }

    // Evitar duplicados accidentales (mismo nombre + subcategoría + color)
    const duplicate = existingGarments.find(
      (g) =>
        g.id !== editingGarment?.id &&
        g.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
        g.subcategory.toLowerCase() === subcategory.trim().toLowerCase() &&
        g.color === color
    );
    if (duplicate) {
      setError(
        'Ya tienes una prenda registrada con el mismo nombre, subcategoría y color.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        categoryId: selectedCategory.id,
        categoryGroup: selectedCategory.group_key,
        categoryName: selectedCategory.name,
        subcategory: subcategory.trim(),
        color,
        brand,
        description,
        cleanlinessStatus,
        photoFile,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo guardar la prenda.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const canRemoveBg = Boolean(photoPreviewUrl) && !isBgRemoved;
  const isBusy = isSubmitting || isRemovingBg;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!isBusy) onClose();
      }}
      title={editingGarment ? 'Editar prenda' : 'Registrar nueva prenda'}
      subtitle={
        editingGarment
          ? 'Actualiza los datos, quita el fondo o reemplaza la fotografía.'
          : 'Toma una foto o súbela desde tu galería; puedes quitarle el fondo con IA.'
      }
      size="md"
    >
      <form className="garment-form" onSubmit={(e) => void handleSubmit(e)}>
        {error && (
          <div className="form-alert" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        {/* Captura / Selección de fotografía + Background Remover */}
        <div className="photo-uploader">
          {photoPreviewUrl ? (
            <div
              className={`photo-preview-frame ${isBgRemoved ? 'is-cutout' : ''}`}
            >
              <img src={photoPreviewUrl} alt="Vista previa de la prenda" />

              {isBgRemoved && !isRemovingBg && (
                <span className="photo-cutout-badge">
                  <Sparkles size={12} />
                  Fondo eliminado
                </span>
              )}

              {photoFile && !isRemovingBg && (
                <span className="photo-size-chip">
                  {isBgRemoved
                    ? `Recorte limpio · ${formatFileSize(photoFile.size)}`
                    : `Original: ${formatFileSize(photoFile.size)} · Se comprimirá al guardar`}
                </span>
              )}

              {isRemovingBg && bgProgress && (
                <div className="bg-progress-overlay" role="status" aria-live="polite">
                  <div className="bg-progress-card">
                    <div className="bg-progress-top">
                      <Loader2 size={16} className="spin" />
                      <span>{bgProgress.label}</span>
                      <strong>{bgProgress.percent}%</strong>
                    </div>
                    <div className="bg-progress-track">
                      <div
                        className="bg-progress-fill"
                        style={{ width: `${bgProgress.percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="photo-placeholder">
              <ImageIcon size={28} />
              <span>Sin fotografía seleccionada</span>
            </div>
          )}

          <div className="photo-buttons">
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only-input"
              onChange={handleFileSelected}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              className="sr-only-input"
              onChange={handleFileSelected}
            />

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => cameraInputRef.current?.click()}
              disabled={isBusy}
            >
              <Camera size={16} />
              Tomar foto
            </button>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={() => galleryInputRef.current?.click()}
              disabled={isBusy}
            >
              <ImageIcon size={16} />
              Galería
            </button>

            {canRemoveBg && (
              <button
                type="button"
                className="btn btn-magic btn-sm"
                onClick={() => void handleRemoveBackground()}
                disabled={isBusy}
              >
                {isRemovingBg ? (
                  <Loader2 size={15} className="spin" />
                ) : (
                  <Wand2 size={15} />
                )}
                Quitar fondo
              </button>
            )}

            {isBgRemoved && (
              <button
                type="button"
                className="btn btn-subtle btn-sm"
                onClick={handleRestoreOriginal}
                disabled={isBusy}
              >
                <Undo2 size={15} />
                Restaurar original
              </button>
            )}
          </div>
        </div>

        {/* Nombre */}
        <div className="form-field">
          <label htmlFor="garment-name">Nombre de la prenda *</label>
          <input
            id="garment-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Camisa Oxford blanca, Tenis blancos..."
            maxLength={80}
            required
          />
        </div>

        {/* Categoría y subcategoría */}
        <div className="form-row-2">
          <div className="form-field">
            <div className="field-label-row">
              <label htmlFor="garment-category">Categoría *</label>
              <button
                type="button"
                className="inline-link-btn"
                onClick={onOpenCustomCategory}
              >
                + Nueva
              </button>
            </div>
            <select
              id="garment-category"
              value={categoryId}
              onChange={(e) => handleCategoryChange(e.target.value)}
              required
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <div className="field-label-row">
              <label htmlFor="garment-subcategory">Subcategoría *</label>
              <button
                type="button"
                className="inline-link-btn"
                onClick={() => setShowNewSubInput((prev) => !prev)}
              >
                {showNewSubInput ? 'Cancelar' : '+ Agregar'}
              </button>
            </div>

            {showNewSubInput ? (
              <div className="inline-sub-adder">
                <input
                  type="text"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  placeholder="Nueva subcategoría"
                  maxLength={40}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={isAddingSub}
                  onClick={() => void handleCreateSubcategory()}
                >
                  {isAddingSub ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
                </button>
              </div>
            ) : (
              <select
                id="garment-subcategory"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                required
              >
                {(selectedCategory?.subcategories ?? []).map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Color visual */}
        <div className="form-field">
          <label>
            Color *{' '}
            <span className="selected-color-name">
              ({GARMENT_COLORS.find((c) => c.id === color)?.label ?? color})
            </span>
          </label>
          <div className="color-picker-grid" role="radiogroup" aria-label="Color de la prenda">
            {GARMENT_COLORS.map((opt) => {
              const isSelected = color === opt.id;
              const isLight = opt.id === 'blanco' || opt.id === 'beige' || opt.id === 'amarillo';
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  title={opt.label}
                  className={`color-dot-btn ${isSelected ? 'is-selected' : ''}`}
                  style={{ backgroundColor: opt.hex }}
                  onClick={() => setColor(opt.id)}
                >
                  {isSelected && (
                    <Check
                      size={14}
                      strokeWidth={2.8}
                      color={isLight ? '#1D1D1F' : '#FFFFFF'}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Marca y estado de limpieza */}
        <div className="form-row-2">
          <div className="form-field">
            <label htmlFor="garment-brand">Marca (opcional)</label>
            <input
              id="garment-brand"
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Ej. Zara, Nike, Levi's..."
              maxLength={50}
            />
          </div>

          <div className="form-field">
            <label htmlFor="garment-cleanliness">Estado de limpieza</label>
            <select
              id="garment-cleanliness"
              value={cleanlinessStatus}
              onChange={(e) =>
                setCleanlinessStatus(e.target.value as CleanlinessStatus)
              }
            >
              {(Object.keys(CLEANLINESS_LABELS) as CleanlinessStatus[]).map(
                (statusKey) => (
                  <option key={statusKey} value={statusKey}>
                    {CLEANLINESS_LABELS[statusKey]}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        {/* Descripción */}
        <div className="form-field">
          <label htmlFor="garment-description">Descripción (opcional)</label>
          <textarea
            id="garment-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ej. Tela fresca de lino, corte slim, ideal para verano..."
            maxLength={240}
          />
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={isBusy}
          >
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={isBusy}>
            {isSubmitting ? (
              <>
                <Loader2 size={16} className="spin" />
                {editingGarment ? 'Guardando...' : 'Subiendo prenda...'}
              </>
            ) : editingGarment ? (
              'Guardar cambios'
            ) : (
              'Guardar prenda'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
