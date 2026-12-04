import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck2,
  CheckCircle2,
  Droplets,
  Layers,
  Loader2,
  Shirt,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { OUTFIT_CATEGORIES } from '../../utils/constants';
import type { Garment, Outfit } from '../../types/domain';
import './RegisterUsageModal.css';

interface RegisterUsageModalProps {
  open: boolean;
  outfits?: Outfit[];
  preselectedOutfit?: Outfit | null;
  directRecommendation?: {
    name: string;
    garments: Garment[];
  } | null;
  onClose: () => void;
  onConfirm: (params: {
    outfit: Outfit | null;
    outfitName: string;
    garments: Garment[];
    usedAtIso: string;
    markGarmentsDirty: boolean;
    notes: string;
  }) => Promise<void>;
}

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const EMPTY_OUTFITS: Outfit[] = [];

export function RegisterUsageModal({
  open,
  outfits = EMPTY_OUTFITS,
  preselectedOutfit = null,
  directRecommendation = null,
  onClose,
  onConfirm,
}: RegisterUsageModalProps) {
  const [selectedOutfitId, setSelectedOutfitId] = useState<string>('');
  const [usedAtLocal, setUsedAtLocal] = useState('');
  const [notes, setNotes] = useState('');
  const [step, setStep] = useState<'details' | 'dirty-prompt'>('details');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preselectedId = preselectedOutfit?.id ?? '';
  const directName = directRecommendation?.name ?? '';

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotes('');
    setUsedAtLocal(toLocalDateTimeInputValue(new Date()));
    setStep('details');

    if (preselectedId) {
      setSelectedOutfitId(preselectedId);
    } else if (directName) {
      setSelectedOutfitId('');
    } else {
      setSelectedOutfitId(outfits[0]?.id ?? '');
    }
    // Solo reinicializar cuando se abre el modal o cambia el outfit/recomendación objetivo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preselectedId, directName]);

  const activeOutfit =
    preselectedOutfit ??
    outfits.find((o) => o.id === selectedOutfitId) ??
    null;

  const activeGarments: Garment[] = directRecommendation
    ? directRecommendation.garments
    : activeOutfit?.garments ?? [];

  const activeName = directRecommendation
    ? directRecommendation.name
    : activeOutfit?.name ?? '';

  const handleContinueToPrompt = () => {
    setError(null);
    if (!directRecommendation && !activeOutfit) {
      setError('Selecciona un outfit para registrar su uso.');
      return;
    }
    if (!usedAtLocal) {
      setError('Indica la fecha y hora de uso.');
      return;
    }
    setStep('dirty-prompt');
  };

  const handleFinalize = async (markGarmentsDirty: boolean) => {
    setIsSaving(true);
    setError(null);
    try {
      const parsedDate = new Date(usedAtLocal);
      const usedAtIso = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      await onConfirm({
        outfit: directRecommendation ? null : activeOutfit,
        outfitName: activeName,
        garments: activeGarments,
        usedAtIso,
        markGarmentsDirty,
        notes,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo registrar el uso.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title={
        step === 'details' ? 'Registrar uso de outfit' : 'Control de limpieza'
      }
      subtitle={
        step === 'details'
          ? 'Se actualizarán automáticamente los contadores del outfit y de cada prenda.'
          : 'Define cómo quedará el estado de limpieza tras utilizar estas prendas.'
      }
      size="sm"
    >
      <div className="register-usage-modal">
        {error && (
          <div className="form-alert" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        {step === 'details' ? (
          <>
            {!preselectedOutfit && !directRecommendation && (
              <div className="form-field">
                <label htmlFor="usage-outfit-select">Selecciona un outfit *</label>
                {outfits.length === 0 ? (
                  <div className="usage-no-outfits">
                    <Layers size={18} />
                    <span>
                      Aún no tienes outfits creados. Crea primero un outfit en la
                      sección Outfits.
                    </span>
                  </div>
                ) : (
                  <select
                    id="usage-outfit-select"
                    value={selectedOutfitId}
                    onChange={(e) => setSelectedOutfitId(e.target.value)}
                  >
                    {outfits.map((o) => {
                      const catLabel =
                        OUTFIT_CATEGORIES.find((c) => c.value === o.category)
                          ?.label ?? o.category;
                      return (
                        <option key={o.id} value={o.id}>
                          {o.name} ({catLabel})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            )}

            {(preselectedOutfit || directRecommendation) && (
              <div className="usage-selected-summary">
                <strong>{activeName}</strong>
                <span>
                  {activeGarments.length}{' '}
                  {activeGarments.length === 1 ? 'prenda' : 'prendas'} incluidas
                </span>
              </div>
            )}

            {activeGarments.length > 0 && (
              <div className="usage-garments-preview">
                {activeGarments.map((g) => (
                  <span key={g.id} className="usage-garment-pill">
                    {g.image_url ? (
                      <img src={g.image_url} alt="" />
                    ) : (
                      <Shirt size={13} />
                    )}
                    <span>{g.name}</span>
                  </span>
                ))}
              </div>
            )}

            <div className="form-field">
              <label htmlFor="usage-datetime">Fecha y hora *</label>
              <input
                id="usage-datetime"
                type="datetime-local"
                value={usedAtLocal}
                onChange={(e) => setUsedAtLocal(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="usage-notes">Notas (opcional)</label>
              <input
                id="usage-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Reunión en oficina, salida con amigos..."
                maxLength={140}
              />
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!directRecommendation && !activeOutfit}
                onClick={handleContinueToPrompt}
              >
                <CalendarCheck2 size={16} />
                Continuar
              </button>
            </div>
          </>
        ) : (
          <div className="dirty-prompt-view">
            <div className="dirty-prompt-icon" aria-hidden="true">
              <Droplets size={26} />
            </div>
            <h3>¿Deseas marcar las prendas utilizadas como sucias?</h3>
            <p>
              Si aceptas, las {activeGarments.length}{' '}
              {activeGarments.length === 1 ? 'prenda' : 'prendas'} de{' '}
              <strong>{activeName}</strong> pasarán a estado <strong>Sucia</strong> y
              quedarán excluidas del generador hasta que las laves.
            </p>

            <div className="dirty-prompt-buttons">
              <button
                type="button"
                className="btn btn-primary dirty-choice-btn"
                disabled={isSaving}
                onClick={() => void handleFinalize(true)}
              >
                {isSaving ? (
                  <Loader2 size={16} className="spin" />
                ) : (
                  <Droplets size={16} />
                )}
                Sí, marcar prendas como sucias
              </button>

              <button
                type="button"
                className="btn btn-secondary dirty-choice-btn"
                disabled={isSaving}
                onClick={() => void handleFinalize(false)}
              >
                <CheckCircle2 size={16} />
                No, conservar estados actuales
              </button>

              <button
                type="button"
                className="back-step-link"
                disabled={isSaving}
                onClick={() => setStep('details')}
              >
                Volver a editar fecha o notas
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
