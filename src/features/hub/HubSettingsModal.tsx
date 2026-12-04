import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Lightbulb,
  Loader2,
  MapPin,
  Plus,
  Search,
  Tablet,
  Trash2,
  Volume2,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import {
  geocodeCity,
  type RoomHubConfig,
  type ShortcutTileConfig,
} from '../../services/roomHubService';
import './HubSettingsModal.css';

interface HubSettingsModalProps {
  open: boolean;
  config: RoomHubConfig;
  onClose: () => void;
  onSave: (nextConfig: RoomHubConfig) => void;
}

export function HubSettingsModal({
  open,
  config,
  onClose,
  onSave,
}: HubSettingsModalProps) {
  const [draft, setDraft] = useState<RoomHubConfig>(config);
  const [cityQuery, setCityQuery] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [cityFeedback, setCityFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(config);
    setCityQuery(config.cityName === 'Ubicación actual' ? '' : config.cityName);
    setCityFeedback(null);
    setError(null);
  }, [open, config]);

  const handleFindCity = async () => {
    if (cityQuery.trim().length < 2) return;
    setIsGeocoding(true);
    setCityFeedback(null);
    try {
      const found = await geocodeCity(cityQuery);
      if (!found) {
        setCityFeedback('No encontramos esa ciudad. Intenta con otro nombre.');
        return;
      }
      setDraft((prev) => ({
        ...prev,
        cityName: found.name,
        latitude: found.latitude,
        longitude: found.longitude,
      }));
      setCityFeedback(`Ubicación fijada: ${found.name}`);
    } catch {
      setCityFeedback('Error al buscar ciudad. Revisa tu conexión.');
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleUseAutoGps = () => {
    setDraft((prev) => ({
      ...prev,
      cityName: 'Ubicación actual',
      latitude: null,
      longitude: null,
    }));
    setCityQuery('');
    setCityFeedback('Usará la ubicación automática del iPad.');
  };

  const updateShortcut = (
    id: string,
    patch: Partial<ShortcutTileConfig>
  ) => {
    setDraft((prev) => ({
      ...prev,
      shortcuts: prev.shortcuts.map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
    }));
  };

  const addShortcut = (group: 'lights' | 'speaker') => {
    const newItem: ShortcutTileConfig = {
      id: `${group}-${Date.now()}`,
      label: group === 'lights' ? 'Nueva escena luz' : 'Nuevo control audio',
      subtitle: group === 'lights' ? 'CozyLife · Atajo' : 'Bocina · Atajo',
      shortcutName: '',
      group,
      accent: group === 'lights' ? 'amber' : 'green',
    };
    setDraft((prev) => ({
      ...prev,
      shortcuts: [...prev.shortcuts, newItem],
    }));
  };

  const removeShortcut = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      shortcuts: prev.shortcuts.filter((s) => s.id !== id),
    }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (draft.cameraUrl.trim()) {
      try {
        const parsed = new URL(draft.cameraUrl.trim());
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          setError('La URL de la cámara debe empezar con http:// o https://.');
          return;
        }
      } catch {
        setError('La URL de la cámara no es válida.');
        return;
      }
    }

    onSave({
      ...draft,
      roomTitle: draft.roomTitle.trim() || 'Mi Cuarto',
      cameraName: draft.cameraName.trim() || 'Cámara del cuarto',
      cameraUrl: draft.cameraUrl.trim(),
    });
    onClose();
  };

  const lightShortcuts = draft.shortcuts.filter((s) => s.group === 'lights');
  const speakerShortcuts = draft.shortcuts.filter((s) => s.group === 'speaker');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Configurar Panel iPad"
      subtitle="Conecta tus Atajos de Apple (CozyLife y bocina), clima y cámara en este iPad."
      size="lg"
    >
      <form className="hub-settings-form" onSubmit={handleSubmit}>
        {error && (
          <div className="form-alert" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        {/* 1. Preferencia de arranque en iPad */}
        <section className="hub-settings-section">
          <div className="hub-settings-title">
            <Tablet size={17} />
            <h3>Comportamiento en este dispositivo</h3>
          </div>

          <label className="hub-toggle-row">
            <div>
              <strong>Abrir siempre en el Panel iPad</strong>
              <span>
                Se guarda solo en este dispositivo (ideal para dejar el iPad en la
                pared sin cambiar cómo abre en tu iPhone).
              </span>
            </div>
            <input
              type="checkbox"
              checked={draft.defaultToHubOnThisDevice}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  defaultToHubOnThisDevice: e.target.checked,
                }))
              }
            />
          </label>

          <div className="form-field">
            <label htmlFor="hub-room-title">Nombre del panel</label>
            <input
              id="hub-room-title"
              type="text"
              value={draft.roomTitle}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, roomTitle: e.target.value }))
              }
              placeholder="Ej. Cuarto de Miguel"
              maxLength={40}
            />
          </div>
        </section>

        {/* 2. Clima en vivo */}
        <section className="hub-settings-section">
          <div className="hub-settings-title">
            <MapPin size={17} />
            <h3>Clima en vivo (Open-Meteo)</h3>
          </div>

          <div className="city-search-row">
            <input
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Escribe tu ciudad (ej. Monterrey, CDMX, Madrid)..."
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isGeocoding}
              onClick={() => void handleFindCity()}
            >
              {isGeocoding ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <Search size={14} />
              )}
              Buscar
            </button>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={handleUseAutoGps}
            >
              GPS
            </button>
          </div>
          {cityFeedback && <span className="field-hint">{cityFeedback}</span>}
        </section>

        {/* 3. Luces CozyLife via Atajos de Apple */}
        <section className="hub-settings-section">
          <div className="hub-settings-header-row">
            <div className="hub-settings-title">
              <Lightbulb size={17} />
              <h3>Luces CozyLife (Atajos de Apple)</h3>
            </div>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={() => addShortcut('lights')}
            >
              <Plus size={14} />
              Agregar botón
            </button>
          </div>
          <p className="field-hint">
            Escribe el <strong>nombre exacto</strong> del atajo tal como aparece en la
            app <strong>Atajos</strong> de tu iPad.
          </p>

          <div className="shortcut-editor-list">
            {lightShortcuts.map((item) => (
              <div key={item.id} className="shortcut-editor-row">
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) =>
                    updateShortcut(item.id, { label: e.target.value })
                  }
                  placeholder="Título en botón"
                  aria-label="Título del botón"
                />
                <input
                  type="text"
                  value={item.shortcutName}
                  onChange={(e) =>
                    updateShortcut(item.id, { shortcutName: e.target.value })
                  }
                  placeholder="Nombre exacto del Atajo en iPad"
                  aria-label="Nombre exacto del atajo"
                />
                <button
                  type="button"
                  className="icon-action-btn icon-action-danger"
                  aria-label="Eliminar atajo"
                  onClick={() => removeShortcut(item.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Bocina y Audio via Atajos de Apple */}
        <section className="hub-settings-section">
          <div className="hub-settings-header-row">
            <div className="hub-settings-title">
              <Volume2 size={17} />
              <h3>Bocina y audio (Atajos de Apple)</h3>
            </div>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={() => addShortcut('speaker')}
            >
              <Plus size={14} />
              Agregar botón
            </button>
          </div>

          <div className="shortcut-editor-list">
            {speakerShortcuts.map((item) => (
              <div key={item.id} className="shortcut-editor-row">
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) =>
                    updateShortcut(item.id, { label: e.target.value })
                  }
                  placeholder="Título en botón"
                  aria-label="Título del botón de audio"
                />
                <input
                  type="text"
                  value={item.shortcutName}
                  onChange={(e) =>
                    updateShortcut(item.id, { shortcutName: e.target.value })
                  }
                  placeholder="Nombre exacto del Atajo en iPad"
                  aria-label="Nombre exacto del atajo de audio"
                />
                <button
                  type="button"
                  className="icon-action-btn icon-action-danger"
                  aria-label="Eliminar atajo"
                  onClick={() => removeShortcut(item.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Cámara / Monitor IP */}
        <section className="hub-settings-section">
          <div className="hub-settings-title">
            <Camera size={17} />
            <h3>Cámara del cuarto (opcional)</h3>
          </div>
          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="hub-cam-name">Etiqueta</label>
              <input
                id="hub-cam-name"
                type="text"
                value={draft.cameraName}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, cameraName: e.target.value }))
                }
                placeholder="Ej. Puerta / Escritorio"
              />
            </div>

            <div className="form-field">
              <label htmlFor="hub-cam-mode">Tipo de transmisión</label>
              <select
                id="hub-cam-mode"
                value={draft.cameraMode}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    cameraMode: e.target.value as 'image' | 'iframe',
                  }))
                }
              >
                <option value="image">MJPEG / Snapshot (ESP32-CAM / IP Cam)</option>
                <option value="iframe">Vista Web / Home Assistant / go2rtc</option>
              </select>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="hub-cam-url">URL de la cámara</label>
            <input
              id="hub-cam-url"
              type="url"
              value={draft.cameraUrl}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, cameraUrl: e.target.value }))
              }
              placeholder="https://... o http://192.168.x.x:81/stream"
            />
            <span className="field-hint">
              Nota: en HTTPS (GitHub Pages), Safari requiere que las cámaras usen
              HTTPS (por ejemplo vía Cloudflare Tunnel o Home Assistant) para evitar
              bloqueo de contenido mixto.
            </span>
          </div>
        </section>

        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary">
            Guardar configuración
          </button>
        </div>
      </form>
    </Modal>
  );
}
