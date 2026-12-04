import { useState, type FormEvent } from 'react';
import { AlertCircle, FolderPlus, Loader2 } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import type { Category, CategoryGroup } from '../../types/domain';
import './GarmentFormModal.css';

interface CustomCategoryModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (input: {
    name: string;
    groupKey: CategoryGroup;
    subcategories: string[];
  }) => Promise<Category>;
}

const GROUP_OPTIONS: Array<{ value: CategoryGroup; label: string }> = [
  { value: 'top', label: 'Parte superior (camisas, abrigos, etc.)' },
  { value: 'bottom', label: 'Parte inferior (pantalones, faldas, etc.)' },
  { value: 'footwear', label: 'Calzado' },
  { value: 'accessory', label: 'Accesorios' },
  { value: 'custom', label: 'Otra categoría personalizada' },
];

export function CustomCategoryModal({
  open,
  onClose,
  onSave,
}: CustomCategoryModalProps) {
  const [name, setName] = useState('');
  const [groupKey, setGroupKey] = useState<CategoryGroup>('custom');
  const [subcategoriesRaw, setSubcategoriesRaw] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    if (isSaving) return;
    setError(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Escribe un nombre de categoría de al menos 2 caracteres.');
      return;
    }

    const subcategories = subcategoriesRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setIsSaving(true);
    try {
      await onSave({
        name: trimmed,
        groupKey,
        subcategories,
      });
      setName('');
      setGroupKey('custom');
      setSubcategoriesRaw('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo guardar la categoría.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Nueva categoría personalizada"
      subtitle="Agrega categorías propias a tu clóset personal."
      size="sm"
    >
      <form className="garment-form" onSubmit={(e) => void handleSubmit(e)}>
        {error && (
          <div className="form-alert" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        <div className="form-field">
          <label htmlFor="custom-cat-name">Nombre de la categoría *</label>
          <input
            id="custom-cat-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Ropa de gimnasio, Trajes, Vestidos..."
            maxLength={50}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="custom-cat-group">Clasificación para el generador</label>
          <select
            id="custom-cat-group"
            value={groupKey}
            onChange={(e) => setGroupKey(e.target.value as CategoryGroup)}
          >
            {GROUP_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="custom-cat-subs">
            Subcategorías (separadas por coma)
          </label>
          <input
            id="custom-cat-subs"
            type="text"
            value={subcategoriesRaw}
            onChange={(e) => setSubcategoriesRaw(e.target.value)}
            placeholder="Ej. Sacos, Chalecos, Blazers"
          />
          <span className="field-hint">
            Si lo dejas vacío se creará la subcategoría «General».
          </span>
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClose}
            disabled={isSaving}
          >
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={isSaving}>
            {isSaving ? (
              <>
                <Loader2 size={16} className="spin" />
                Guardando...
              </>
            ) : (
              <>
                <FolderPlus size={16} />
                Crear categoría
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
