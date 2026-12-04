import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Droplets,
  Edit3,
  Loader2,
  Tag,
  Trash2,
  WashingMachine,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { CLEANLINESS_LABELS, GARMENT_COLORS } from '../../utils/constants';
import type { CleanlinessStatus, Garment } from '../../types/domain';
import './GarmentDetailModal.css';

interface GarmentDetailModalProps {
  garment: Garment | null;
  onClose: () => void;
  onEdit: (garment: Garment) => void;
  onDelete: (garment: Garment) => Promise<void>;
  onChangeCleanliness: (
    garment: Garment,
    nextStatus: CleanlinessStatus
  ) => Promise<void>;
}

const CLEANLINESS_OPTIONS: Array<{
  value: CleanlinessStatus;
  icon: typeof CheckCircle2;
}> = [
  { value: 'clean', icon: CheckCircle2 },
  { value: 'dirty', icon: Droplets },
  { value: 'laundry', icon: WashingMachine },
];

export function GarmentDetailModal({
  garment,
  onClose,
  onEdit,
  onDelete,
  onChangeCleanliness,
}: GarmentDetailModalProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<CleanlinessStatus | null>(
    null
  );

  if (!garment) return null;

  const colorInfo = GARMENT_COLORS.find((c) => c.id === garment.color);
  const createdDate = new Date(garment.created_at).toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const handleStatusClick = async (nextStatus: CleanlinessStatus) => {
    if (garment.cleanliness_status === nextStatus || updatingStatus) return;
    setUpdatingStatus(nextStatus);
    try {
      await onChangeCleanliness(garment, nextStatus);
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete(garment);
      setConfirmingDelete(false);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      open={Boolean(garment)}
      onClose={() => {
        if (!isDeleting) {
          setConfirmingDelete(false);
          onClose();
        }
      }}
      title={garment.name}
      subtitle={`${garment.category_name} · ${garment.subcategory}`}
      size="md"
    >
      <div className="garment-detail">
        <div className="garment-detail-photo">
          {garment.image_url ? (
            <img src={garment.image_url} alt={garment.name} />
          ) : (
            <div className="garment-detail-no-photo">Sin imagen</div>
          )}
        </div>

        {/* Estado de limpieza interactivo */}
        <div className="detail-section">
          <span className="detail-label">Estado de limpieza</span>
          <div className="cleanliness-switcher">
            {CLEANLINESS_OPTIONS.map(({ value, icon: Icon }) => {
              const active = garment.cleanliness_status === value;
              const loading = updatingStatus === value;
              return (
                <button
                  key={value}
                  type="button"
                  className={`cleanliness-btn cleanliness-${value} ${
                    active ? 'is-active' : ''
                  }`}
                  disabled={Boolean(updatingStatus)}
                  onClick={() => void handleStatusClick(value)}
                >
                  {loading ? (
                    <Loader2 size={15} className="spin" />
                  ) : (
                    <Icon size={15} />
                  )}
                  <span>{CLEANLINESS_LABELS[value]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Metadatos */}
        <div className="detail-meta-grid">
          <div className="detail-meta-item">
            <span className="detail-label">Color</span>
            <span className="detail-color-value">
              <span
                className="detail-color-swatch"
                style={{ backgroundColor: colorInfo?.hex ?? '#8E8E93' }}
              />
              {colorInfo?.label ?? garment.color}
            </span>
          </div>

          <div className="detail-meta-item">
            <span className="detail-label">Marca</span>
            <span>
              <Tag size={13} className="inline-meta-icon" />
              {garment.brand || 'Sin marca'}
            </span>
          </div>

          <div className="detail-meta-item">
            <span className="detail-label">Registrada el</span>
            <span>
              <Calendar size={13} className="inline-meta-icon" />
              {createdDate}
            </span>
          </div>

          <div className="detail-meta-item">
            <span className="detail-label">Actividad</span>
            <span>
              {garment.usage_count} {garment.usage_count === 1 ? 'uso' : 'usos'} ·{' '}
              {garment.wash_count}{' '}
              {garment.wash_count === 1 ? 'lavado' : 'lavados'}
            </span>
          </div>
        </div>

        {garment.description && (
          <div className="detail-section">
            <span className="detail-label">Descripción</span>
            <p className="detail-description">{garment.description}</p>
          </div>
        )}

        {/* Confirmación de borrado o acciones */}
        {confirmingDelete ? (
          <div className="delete-confirm-box">
            <p>
              ¿Eliminar <strong>{garment.name}</strong> de tu clóset? El historial
              previo de outfits y usos se conservará intacto.
            </p>
            <div className="delete-confirm-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={isDeleting}
                onClick={() => setConfirmingDelete(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
              >
                {isDeleting ? (
                  <>
                    <Loader2 size={15} className="spin" />
                    Eliminando...
                  </>
                ) : (
                  'Sí, eliminar'
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="detail-actions">
            <button
              type="button"
              className="btn btn-subtle btn-danger-ghost"
              onClick={() => setConfirmingDelete(true)}
            >
              <Trash2 size={16} />
              Eliminar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onEdit(garment)}
            >
              <Edit3 size={16} />
              Editar prenda
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
