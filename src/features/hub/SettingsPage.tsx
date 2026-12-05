import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Camera,
  Check,
  Cloud,
  Lightbulb,
  Loader2,
  MapPin,
  Music2,
  Plus,
  RotateCcw,
  Search,
  Tablet,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Toast, type ToastMessage } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import {
  CALENDAR_FEED_COLORS,
  DEFAULT_WIDGET_LAYOUT,
  fetchCloudHubState,
  geocodeCity,
  loadRoomHubConfig,
  saveCloudHubConfig,
  toAppleMusicEmbedUrl,
  type CalendarFeedConfig,
  type RoomHubConfig,
  type ShortcutTileConfig,
} from '../../services/roomHubService';
import { normalizeCalendarFeedUrl } from '../../utils/icsParser';
import './SettingsPage.css';

export function SettingsPage() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const [draft, setDraft] = useState<RoomHubConfig>(() => loadRoomHubConfig());
  const [cityQuery, setCityQuery] = useState(() => {
    const initial = loadRoomHubConfig().cityName;
    return initial === 'Automático' || initial === 'Ubicación actual'
      ? ''
      : initial;
  });
  const [cloudSynced, setCloudSynced] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [cityFeedback, setCityFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void fetchCloudHubState(userId).then((res) => {
      if (!active) return;
      setDraft(res.config);
      setCityQuery(
        res.config.cityName === 'Automático' ||
          res.config.cityName === 'Ubicación actual'
          ? ''
          : res.config.cityName
      );
      setCloudSynced(res.synced);
      setSchemaMissing(res.schemaMissing);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  };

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

  const updateShortcut = (id: string, patch: Partial<ShortcutTileConfig>) => {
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

  const handleResetLayout = async () => {
    const next = { ...draft, widgetLayout: DEFAULT_WIDGET_LAYOUT };
    setDraft(next);
    const res = await saveCloudHubConfig(userId, next);
    setCloudSynced(res.synced);
    setSchemaMissing(res.schemaMissing);
    showToast(
      'success',
      res.synced
        ? 'Widgets restablecidos y sincronizados en la nube.'
        : 'Widgets restablecidos en este dispositivo.'
    );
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

    if (
      draft.appleMusicUrl.trim() &&
      !toAppleMusicEmbedUrl(draft.appleMusicUrl)
    ) {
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

    let finalDraft: RoomHubConfig = { ...draft, calendarFeeds: cleanedFeeds };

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

    const saved: RoomHubConfig = {
      ...finalDraft,
      roomTitle: finalDraft.roomTitle.trim() || 'MiHub',
      cameraName: finalDraft.cameraName.trim() || 'Cámara del cuarto',
      cameraUrl: finalDraft.cameraUrl.trim(),
      appleMusicUrl: finalDraft.appleMusicUrl.trim(),
      googleClientId: finalDraft.googleClientId.trim(),
    };

    setIsSaving(true);
    setDraft(saved);
    const res = await saveCloudHubConfig(userId, saved);
    setIsSaving(false);
    setCloudSynced(res.synced);
    setSchemaMissing(res.schemaMissing);

    if (res.synced) {
      showToast(
        'success',
        'Configuración guardada y sincronizada entre tu compu, iPhone y iPad.'
      );
    } else if (res.schemaMissing) {
      showToast(
        'error',
        'Guardado local. Ejecuta 005_hub_sync_and_missions.sql en Supabase para sincronizar entre dispositivos.'
      );
    } else {
      showToast('success', 'Configuración guardada en este dispositivo.');
    }
  };

  const lightShortcuts = draft.shortcuts.filter((s) => s.group === 'lights');
  const speakerShortcuts = draft.shortcuts.filter((s) => s.group === 'speaker');

  return (
    <div className="settings-page">
      <PageHeader
        eyebrow="Principal · MiHub"
        title="Configuración"
        subtitle="Edita tus calendarios, Apple Music, CozyLife, clima y cámara desde tu compu, iPhone o iPad."
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {cloudSynced && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 999,
                  background: 'rgba(22, 163, 74, 0.12)',
                  color: '#15803d',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                <Cloud size={14} />
                Sincronizado en la nube
              </span>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void handleResetLayout()}
            >
              <RotateCcw size={15} />
              Restablecer widgets
            </button>
          </div>
        }
      />

      {schemaMissing && (
        <div className="form-alert" role="alert" style={{ marginBottom: 14 }}>
          <AlertCircle size={17} />
          <span>
            Para que tus links se sincronicen entre tu compu, iPhone y iPad sin
            reiniciarse, ejecuta{' '}
            <code>supabase/migrations/005_hub_sync_and_missions.sql</code> en el
            SQL Editor de Supabase.
          </span>
        </div>
      )}

      <form
        className="settings-sections-stack"
        onSubmit={(e) => void handleSubmit(e)}
      >
        {error && (
          <div className="form-alert" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        {/* 1. Panel e IDLE */}
        <section className="settings-card surface-card">
          <div className="hub-settings-title">
            <Tablet size={18} />
            <h2>Panel iPad y Modo IDLE</h2>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="cfg-room-title">Nombre del panel</label>
              <input
                id="cfg-room-title"
                type="text"
                value={draft.roomTitle}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, roomTitle: e.target.value }))
                }
                placeholder="Ej. Mi Cuarto"
                maxLength={40}
              />
            </div>

            <div className="form-field">
              <label htmlFor="cfg-idle-timeout">
                Modo IDLE automático (ahorro de energía)
              </label>
              <select
                id="cfg-idle-timeout"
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

        {/* 2. Clima */}
        <section className="settings-card surface-card">
          <div className="hub-settings-title">
            <MapPin size={18} />
            <h2>Clima en vivo</h2>
          </div>

          <div className="city-search-row">
            <input
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Escribe tu ciudad fija (ej. Monterrey, CDMX)..."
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

        {/* 3. Calendarios */}
        <section className="settings-card surface-card">
          <div className="hub-settings-header-row">
            <div className="hub-settings-title">
              <CalendarDays size={18} />
              <h2>Google Calendar (Gmail) y Múltiples Calendarios</h2>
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

          <div className="form-field">
            <label htmlFor="cfg-google-client-id">
              Opción A · Iniciar sesión con Gmail (Google OAuth Client ID)
            </label>
            <input
              id="cfg-google-client-id"
              type="text"
              value={draft.googleClientId}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  googleClientId: e.target.value,
                }))
              }
              placeholder="1234567890-xxxx.apps.googleusercontent.com"
            />
          </div>

          <div className="feeds-subsection">
            <span className="feeds-sub-label">
              Opción B · Múltiples enlaces privados iCal (.ics / webcal://)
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
                          updateCalendarFeed(feed.id, {
                            colorHex: e.target.value,
                          })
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
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 4. Luces CozyLife */}
        <section className="settings-card surface-card">
          <div className="hub-settings-header-row">
            <div className="hub-settings-title">
              <Lightbulb size={18} />
              <h2>Luces CozyLife (Atajos de Apple)</h2>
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
                />
                <input
                  type="text"
                  value={item.shortcutName}
                  onChange={(e) =>
                    updateShortcut(item.id, { shortcutName: e.target.value })
                  }
                  placeholder="Nombre exacto del Atajo en iPad"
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

        {/* 5. Apple Music */}
        <section className="settings-card surface-card">
          <div className="hub-settings-header-row">
            <div className="hub-settings-title">
              <Music2 size={18} />
              <h2>Apple Music y Bocina</h2>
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
            <label htmlFor="cfg-apple-music-url">
              Playlist o álbum incrustado de Apple Music
            </label>
            <input
              id="cfg-apple-music-url"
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
                />
                <input
                  type="text"
                  value={item.shortcutName}
                  onChange={(e) =>
                    updateShortcut(item.id, { shortcutName: e.target.value })
                  }
                  placeholder="Nombre exacto del Atajo de Music"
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

        {/* 6. Cámara */}
        <section className="settings-card surface-card">
          <div className="hub-settings-title">
            <Camera size={18} />
            <h2>Cámara del cuarto</h2>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="cfg-cam-name">Etiqueta</label>
              <input
                id="cfg-cam-name"
                type="text"
                value={draft.cameraName}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, cameraName: e.target.value }))
                }
              />
            </div>

            <div className="form-field">
              <label htmlFor="cfg-cam-mode">Tipo de transmisión</label>
              <select
                id="cfg-cam-mode"
                value={draft.cameraMode}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    cameraMode: e.target.value as 'image' | 'iframe',
                  }))
                }
              >
                <option value="image">MJPEG / Snapshot (IP Cam)</option>
                <option value="iframe">Vista Web / Home Assistant</option>
              </select>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="cfg-cam-url">URL de la cámara (opcional)</label>
            <input
              id="cfg-cam-url"
              type="url"
              value={draft.cameraUrl}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, cameraUrl: e.target.value }))
              }
              placeholder="https://..."
            />
          </div>
        </section>

        <div className="settings-save-bar">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isGeocoding || isSaving}
          >
            {isGeocoding || isSaving ? (
              <>
                <Loader2 size={16} className="spin" />
                Guardando...
              </>
            ) : (
              <>
                <Check size={16} />
                Guardar y sincronizar
              </>
            )}
          </button>
        </div>
      </form>

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
