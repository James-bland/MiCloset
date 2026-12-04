import { useEffect, useState } from 'react';
import {
  Calendar,
  CalendarCheck2,
  Clock,
  Copy,
  Edit3,
  Heart,
  Loader2,
  Shirt,
  Trash2,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { fetchOutfitUsageHistory } from '../../services/outfitService';
import { CLEANLINESS_LABELS, OUTFIT_CATEGORIES } from '../../utils/constants';
import type { Outfit, UsageRecord } from '../../types/domain';
import { OutfitCollage } from './OutfitCollage';
import './OutfitDetailModal.css';

interface OutfitDetailModalProps {
  outfit: Outfit | null;
  userId: string;
  onClose: () => void;
  onEdit: (outfit: Outfit) => void;
  onDuplicate: (outfit: Outfit) => Promise<void>;
  onDelete: (outfit: Outfit) => Promise<void>;
  onToggleFavorite: (outfit: Outfit) => Promise<void>;
  onRegisterUsage: (outfit: Outfit) => void;
}

export function OutfitDetailModal({
  outfit,
  userId,
  onClose,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleFavorite,
  onRegisterUsage,
}: OutfitDetailModalProps) {
  const [history, setHistory] = useState<UsageRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busyAction, setBusyAction] = useState<'duplicate' | 'delete' | 'fav' | null>(
    null
  );

  useEffect(() => {
    if (!outfit || !userId) return;
    setConfirmingDelete(false);
    setLoadingHistory(true);
    let active = true;

    fetchOutfitUsageHistory(userId, outfit.id)
      .then((records) => {
        if (active) setHistory(records);
      })
      .catch(() => {
        if (active) setHistory([]);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });

    return () => {
      active = false;
    };
  }, [outfit, userId]);

  if (!outfit) return null;

  const categoryLabel =
    OUTFIT_CATEGORIES.find((c) => c.value === outfit.category)?.label ??
    outfit.category;
  const createdDate = new Date(outfit.created_at).toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const lastUsedLabel = outfit.last_used_at
    ? new Date(outfit.last_used_at).toLocaleDateString('es-MX', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Nunca utilizado';

  const items = outfit.items ?? [];

  const handleDuplicate = async () => {
    setBusyAction('duplicate');
    try {
      await onDuplicate(outfit);
      onClose();
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async () => {
    setBusyAction('delete');
    try {
      await onDelete(outfit);
      setConfirmingDelete(false);
      onClose();
    } finally {
      setBusyAction(null);
    }
  };

  const handleFavorite = async () => {
    setBusyAction('fav');
    try {
      await onToggleFavorite(outfit);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Modal
      open={Boolean(outfit)}
      onClose={() => {
        if (!busyAction) onClose();
      }}
      title={outfit.name}
      subtitle={`${categoryLabel} · ${items.length} ${
        items.length === 1 ? 'prenda' : 'prendas'
      }`}
      size="md"
    >
      <div className="outfit-detail">
        <div className="outfit-detail-media">
          <OutfitCollage
            name={outfit.name}
            customImageUrl={outfit.image_url}
            items={items}
            aspectRatio="wide"
          />
          <button
            type="button"
            className={`detail-fav-btn ${outfit.is_favorite ? 'is-favorite' : ''}`}
            disabled={busyAction === 'fav'}
            aria-label={
              outfit.is_favorite ? 'Quitar de favoritos' : 'Marcar como favorito'
            }
            onClick={() => void handleFavorite()}
          >
            <Heart
              size={18}
              fill={outfit.is_favorite ? 'currentColor' : 'none'}
            />
          </button>
        </div>

        {/* Resumen de fechas y usos */}
        <div className="detail-meta-grid">
          <div className="detail-meta-item">
            <span className="detail-label">Categoría</span>
            <span>{categoryLabel}</span>
          </div>
          <div className="detail-meta-item">
            <span className="detail-label">Veces utilizado</span>
            <span>
              {outfit.usage_count} {outfit.usage_count === 1 ? 'vez' : 'veces'}
            </span>
          </div>
          <div className="detail-meta-item">
            <span className="detail-label">Creado el</span>
            <span>
              <Calendar size={13} className="inline-meta-icon" />
              {createdDate}
            </span>
          </div>
          <div className="detail-meta-item">
            <span className="detail-label">Último uso</span>
            <span>
              <Clock size={13} className="inline-meta-icon" />
              {lastUsedLabel}
            </span>
          </div>
        </div>

        {outfit.description && (
          <div className="detail-section">
            <span className="detail-label">Descripción</span>
            <p className="detail-description">{outfit.description}</p>
          </div>
        )}

        {/* Prendas que lo componen */}
        <div className="detail-section">
          <span className="detail-label">Prendas incluidas ({items.length})</span>
          <ul className="outfit-items-list">
            {items.map((item) => (
              <li
                key={item.link_id}
                className={`outfit-item-row ${item.is_deleted ? 'is-deleted' : ''}`}
              >
                <div className="outfit-item-thumb">
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} />
                  ) : (
                    <Shirt size={16} />
                  )}
                </div>
                <div className="outfit-item-info">
                  <strong>{item.name}</strong>
                  <span>
                    {item.category_name}
                    {item.subcategory ? ` · ${item.subcategory}` : ''}
                  </span>
                </div>
                {item.is_deleted ? (
                  <span className="item-status-tag tag-deleted">
                    Retirada del clóset
                  </span>
                ) : item.cleanliness_status ? (
                  <span className={`item-status-tag tag-${item.cleanliness_status}`}>
                    {CLEANLINESS_LABELS[item.cleanliness_status]}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>

        {/* Historial de uso del outfit */}
        <div className="detail-section">
          <span className="detail-label">Historial de uso</span>
          {loadingHistory ? (
            <div className="history-loading">
              <Loader2 size={15} className="spin" />
              <span>Consultando historial...</span>
            </div>
          ) : history.length === 0 ? (
            <p className="history-empty-note">
              Este outfit aún no tiene registros de uso. Presiona «Registrar uso»
              para guardar la fecha, hora y actualizar tus contadores.
            </p>
          ) : (
            <ul className="outfit-history-list">
              {history.map((rec) => (
                <li key={rec.id} className="outfit-history-row">
                  <Clock size={14} />
                  <span>
                    {new Date(rec.used_at).toLocaleString('es-MX', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                  {rec.marked_dirty && (
                    <span className="history-dirty-tag">Prendas marcadas sucias</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Confirmación de eliminación o barra de acciones */}
        {confirmingDelete ? (
          <div className="delete-confirm-box">
            <p>
              ¿Eliminar el outfit <strong>{outfit.name}</strong>? Tus prendas y el
              historial previo de usos permanecerán intactos.
            </p>
            <div className="delete-confirm-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busyAction === 'delete'}
                onClick={() => setConfirmingDelete(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={busyAction === 'delete'}
                onClick={() => void handleDelete()}
              >
                {busyAction === 'delete' ? (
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
          <div className="outfit-detail-actions">
            <button
              type="button"
              className="btn btn-subtle btn-danger-ghost btn-sm"
              disabled={Boolean(busyAction)}
              onClick={() => setConfirmingDelete(true)}
            >
              <Trash2 size={15} />
              Eliminar
            </button>

            <div className="outfit-detail-right-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={Boolean(busyAction)}
                onClick={() => void handleDuplicate()}
              >
                {busyAction === 'duplicate' ? (
                  <Loader2 size={15} className="spin" />
                ) : (
                  <Copy size={15} />
                )}
                Duplicar
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={Boolean(busyAction)}
                onClick={() => onEdit(outfit)}
              >
                <Edit3 size={15} />
                Editar
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={Boolean(busyAction)}
                onClick={() => onRegisterUsage(outfit)}
              >
                <CalendarCheck2 size={15} />
                Registrar uso
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
