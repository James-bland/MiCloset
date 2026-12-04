import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import type { UsageRecord } from '../../types/domain';

interface EditUsageRecordModalProps {
  record: UsageRecord | null;
  onClose: () => void;
  onSave: (
    record: UsageRecord,
    patch: { usedAtIso: string; notes: string }
  ) => Promise<void>;
}

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function EditUsageRecordModal({
  record,
  onClose,
  onSave,
}: EditUsageRecordModalProps) {
  const [usedAtLocal, setUsedAtLocal] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!record) return;
    setUsedAtLocal(toLocalInput(record.used_at));
    setNotes(record.notes ?? '');
    setError(null);
  }, [record]);

  if (!record) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsed = new Date(usedAtLocal);
    if (Number.isNaN(parsed.getTime())) {
      setError('Selecciona una fecha y hora válidas.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(record, {
        usedAtIso: parsed.toISOString(),
        notes,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo corregir el registro.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(record)}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title="Corregir registro de uso"
      subtitle={record.outfit_name_snapshot}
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
          <label htmlFor="edit-usage-datetime">Fecha y hora *</label>
          <input
            id="edit-usage-datetime"
            type="datetime-local"
            value={usedAtLocal}
            onChange={(e) => setUsedAtLocal(e.target.value)}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="edit-usage-notes">Notas</label>
          <input
            id="edit-usage-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notas opcionales..."
            maxLength={140}
          />
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isSaving}
            onClick={onClose}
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
              'Guardar corrección'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
