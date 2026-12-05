import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Camera,
  Lightbulb,
  Loader2,
  MapPin,
  Music2,
  Plus,
  Search,
  Tablet,
  Trash2,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import {
  CALENDAR_FEED_COLORS,
  geocodeCity,
  toAppleMusicEmbedUrl,
  type CalendarFeedConfig,
  type RoomHubConfig,
  type ShortcutTileConfig,
} from '../../services/roomHubService';
import { normalizeCalendarFeedUrl } from '../../utils/icsParser';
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
    setCityQuery(
      config.cityName === 'Automático' || config.cityName === 'Ubicación actual'
        ? ''
        : config.cityName
    );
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

  const handleUseAutoLocation = () => {
    setDraft((prev) => ({
      ...prev,
      cityName: 'Automático',
      latitude: null,
      longitude: null,
    }));
    setCityQuery('');
    setCityFeedback('Detectará automáticamente tu ciudad.');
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
      label: group === 'lights' ? 'Nueva escena luz' : 'Nuevo control Music',
      subtitle: group === 'lights' ? 'CozyLife · Atajo' : 'Apple Music · Atajo',
      shortcutName: '',
      group,
      accent: group === 'lights' ? 'amber' : 'rose',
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

  const addCalendarFeed = () => {
    const colorHex =
      CALENDAR_FEED_COLORS[
        draft.calendarFeeds.length % CALENDAR_FEED_COLORS.length
      ];
    const nextFeed: CalendarFeedConfig = {
      id: `cal-${Date.now()}`,
      name: `Calendario ${draft.calendarFeeds.length + 1}`,
      url: '',
      colorHex,
      enabled: true,
    };
    setDraft((prev) => ({
      ...prev,
      calendarFeeds: [...prev.calendarFeeds, nextFeed],
    }));
  };

  const updateCalendarFeed = (
    id: string,
    patch: Partial<CalendarFeedConfig>
  ) => {
    setDraft((prev) => ({
      ...prev,
      calendarFeeds: prev.calendarFeeds.map((f) =>
        f.id === id ? { ...f, ...patch } : f
      ),
    }));
  };

  const removeCalendarFeed = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      calendarFeeds: prev.calendarFeeds.filter((f) => f.id !== id),
    }));
  };

  const handleSubmit = async (event: FormEvent) => {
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

    if (draft.appleMusicUrl.trim() && !toAppleMusicEmbedUrl(draft.appleMusicUrl)) {
      setError(
        'El enlace de Apple Music debe ser una URL de music.apple.com (playlist o álbum).'
      );
      return;
    }

    const cleanedFeeds: CalendarFeedConfig[] = [];
    for (const feed of draft.calendarFeeds) {
      const trimmedUrl = feed.url.trim();
      if (!trimmedUrl) continue;
      try {
        const normalized = normalizeCalendarFeedUrl(trimmedUrl);
        const parsed = new URL(normalized);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          setError(
            `El enlace de "${feed.name}" debe empezar con https:// o webcal://.`
          );
          return;
        }
      } catch {
        setError(`El enlace del calendario "${feed.name}" no es válido.`);
        return;
      }
      cleanedFeeds.push({
        ...feed,
        name: feed.name.trim() || 'Calendario',
        url: trimmedUrl,
      });
    }

    let finalDraft = { ...draft, calendarFeeds: cleanedFeeds };

    const typedCity = cityQuery.trim();
    if (
      typedCity.length >= 2 &&
      typedCity.toLowerCase() !== draft.cityName.toLowerCase()
    ) {
      setIsGeocoding(true);
      try {
        const found = await geocodeCity(typedCity);
        if (found) {
          finalDraft = {
            ...finalDraft,
            cityName: found.name,
            latitude: found.latitude,
            longitude: found.longitude,
          };
        }
      } finally {
        setIsGeocoding(false);
      }
    }

    onSave({
      ...finalDraft,
      roomTitle: finalDraft.roomTitle.trim() || 'Mi Cuarto',
      cameraName: finalDraft.cameraName.trim() || 'Cámara del cuarto',
      cameraUrl: finalDraft.cameraUrl.trim(),
      appleMusicUrl: finalDraft.appleMusicUrl.trim(),
      googleClientId: finalDraft.googleClientId.trim(),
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
      subtitle="Conecta tu Gmail (múltiples calendarios), clima, CozyLife, Apple Music y cámara."
      size="lg"
    >
      <form className="hub-settings-form" onSubmit={(e) => void handleSubmit(e)}>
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
                Se guarda solo en este dispositivo (tu iPhone seguirá entrando
                directo a MiCloset).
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

          <div className="form-row-2">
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

            <div className="form-field">
              <label htmlFor="hub-idle-timeout">
                Modo IDLE automático (ahorro de energía)
              </label>
              <select
                id="hub-idle-timeout"
                value={draft.idleTimeoutMinutes}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    idleTimeoutMinutes: Number(e.target.value),
                  }))
                }
              >
                <option value={0}>Solo manual</option>
                <option value={1}>Tras 1 minuto sin tocar</option>
                <option value={2}>Tras 2 minutos sin tocar</option>
                <option value={5}>Tras 5 minutos sin tocar</option>
                <option value={10}>Tras 10 minutos sin tocar</option>
              </select>
            </div>
          </div>
        </section>

        {/* 2. Clima en vivo */}
        <section className="hub-settings-section">
          <div className="hub-settings-title">
            <MapPin size={17} />
            <h3>Clima en vivo</h3>
          </div>

          <div className="city-search-row">
            <input
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Escribe tu ciudad (ej. Monterrey, CDMX, Guadalajara)..."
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
              onClick={handleUseAutoLocation}
            >
              Automático
            </button>
          </div>
          {cityFeedback && <span className="field-hint">{cityFeedback}</span>}
        </section>

        {/* 3. Google Calendar (Gmail) + Múltiples calendarios (.ics) */}
        <section className="hub-settings-section">
          <div className="hub-settings-header-row">
            <div className="hub-settings-title">
              <CalendarDays size={17} />
              <h3>Google Calendar (Gmail) y Múltiples Calendarios</h3>
            </div>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={addCalendarFeed}
            >
              <Plus size={14} />
              Agregar calendario (.ics)
            </button>
          </div>

          {/* Opción A: Inicio de sesión directo con cuenta Gmail */}
          <div className="form-field">
            <label htmlFor="hub-google-client-id">
              Opción A · Iniciar sesión con tu Gmail (Google OAuth Client ID)
            </label>
            <input
              id="hub-google-client-id"
              type="text"
              value={draft.googleClientId}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, googleClientId: e.target.value }))
              }
              placeholder="1234567890-xxxx.apps.googleusercontent.com"
            />
            <span className="field-hint">
              Al pegar tu Client ID de Google Cloud, aparecerá el botón{' '}
              <strong>«Conectar Gmail»</strong> en el calendario para activar todos
              tus calendarios de Google con un clic.
            </span>
          </div>

          {/* Opción B: Múltiples calendarios privados de Gmail / iCloud por enlace .ics */}
          <div className="feeds-subsection">
            <span className="feeds-sub-label">
              Opción B · Agregar múltiples calendarios por enlace privado iCal (sin
              Google Cloud)
            </span>
            <span className="field-hint">
              En <strong>calendar.google.com</strong> → Configuración del calendario
              → <strong>«Dirección secreta en formato iCal»</strong> (mantiene tu
              calendario privado). Repite para cada calendario que quieras ver
              (Personal, Escuela, Gym, etc.).
            </span>

            {draft.calendarFeeds.length > 0 && (
              <div className="calendar-feeds-editor">
                {draft.calendarFeeds.map((feed) => (
                  <div key={feed.id} className="calendar-feed-row">
                    <div className="calendar-feed-top">
                      <input
                        type="color"
                        value={feed.colorHex}
                        onChange={(e) =>
                          updateCalendarFeed(feed.id, { colorHex: e.target.value })
                        }
                        aria-label="Color del calendario"
                        className="feed-color-input"
                      />
                      <input
                        type="text"
                        value={feed.name}
                        onChange={(e) =>
                          updateCalendarFeed(feed.id, { name: e.target.value })
                        }
                        placeholder="Ej. Personal, Universidad, Gym..."
                        aria-label="Nombre del calendario"
                      />
                      <button
                        type="button"
                        className="icon-action-btn icon-action-danger"
                        aria-label="Eliminar calendario"
                        onClick={() => removeCalendarFeed(feed.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={feed.url}
                      onChange={(e) =>
                        updateCalendarFeed(feed.id, { url: e.target.value })
                      }
                      placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                      aria-label="URL secreta iCal del calendario"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 4. Luces CozyLife via Atajos de Apple */}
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

        {/* 5. Apple Music + Bocina */}
        <section className="hub-settings-section">
          <div className="hub-settings-header-row">
            <div className="hub-settings-title">
              <Music2 size={17} />
              <h3>Apple Music y Bocina</h3>
            </div>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={() => addShortcut('speaker')}
            >
              <Plus size={14} />
              Agregar atajo
            </button>
          </div>

          <div className="form-field">
            <label htmlFor="hub-apple-music-url">
              Playlist o álbum de Apple Music incrustado (opcional)
            </label>
            <input
              id="hub-apple-music-url"
              type="url"
              value={draft.appleMusicUrl}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, appleMusicUrl: e.target.value }))
              }
              placeholder="https://music.apple.com/mx/playlist/..."
            />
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
                  aria-label="Título del botón de Apple Music"
                />
                <input
                  type="text"
                  value={item.shortcutName}
                  onChange={(e) =>
                    updateShortcut(item.id, { shortcutName: e.target.value })
                  }
                  placeholder="Nombre exacto del Atajo de Music"
                  aria-label="Nombre exacto del atajo de Music"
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

        {/* 6. Cámara / Monitor IP */}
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
          </div>
        </section>

        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={isGeocoding}>
            {isGeocoding ? (
              <>
                <Loader2 size={15} className="spin" />
                Buscando ciudad...
              </>
            ) : (
              'Guardar configuración'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
