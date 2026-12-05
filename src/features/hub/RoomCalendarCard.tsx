import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Mail,
  MapPin,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
} from 'lucide-react';
import {
  loadRoomEvents,
  saveRoomEvents,
  type CalendarFeedConfig,
  type RoomCalendarEvent,
} from '../../services/roomHubService';
import {
  clearStoredGoogleToken,
  connectGoogleCalendar,
  fetchGoogleCalendarList,
  fetchGoogleCalendarsEvents,
  loadStoredGoogleToken,
  type GoogleCalendarSummary,
} from '../../services/googleCalendarService';
import {
  fetchCalendarFeedEvents,
  type SyncedCalendarEvent,
} from '../../utils/icsParser';
import './RoomCalendarCard.css';

interface RoomCalendarCardProps {
  googleClientId: string;
  selectedGoogleCalendarIds: string[];
  calendarFeeds: CalendarFeedConfig[];
  localEvents?: RoomCalendarEvent[];
  onChangeLocalEvents?: (events: RoomCalendarEvent[]) => void;
  onChangeSelectedGoogleCalendars: (ids: string[]) => void;
  onToggleFeedEnabled: (feedId: string) => void;
  onOpenSettings: () => void;
}

interface UnifiedEvent {
  id: string;
  date: string;
  time: string;
  title: string;
  location?: string;
  colorHex: string;
  calendarName: string;
  source: 'local' | 'google' | 'ical';
}

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const LOCAL_COLOR_HEX: Record<RoomCalendarEvent['color'], string> = {
  blue: '#0071E3',
  rose: '#FF2D55',
  green: '#34C759',
  amber: '#FF9500',
  purple: '#AF52DE',
};
const EVENT_COLORS: Array<RoomCalendarEvent['color']> = [
  'blue',
  'rose',
  'green',
  'amber',
  'purple',
];

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function RoomCalendarCard({
  googleClientId,
  selectedGoogleCalendarIds,
  calendarFeeds,
  localEvents: controlledLocalEvents,
  onChangeLocalEvents,
  onChangeSelectedGoogleCalendars,
  onToggleFeedEnabled,
  onOpenSettings,
}: RoomCalendarCardProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);

  const [viewMonth, setViewMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [internalLocalEvents, setInternalLocalEvents] = useState<RoomCalendarEvent[]>(
    () => loadRoomEvents()
  );
  const localEvents = controlledLocalEvents ?? internalLocalEvents;

  const updateLocalEvents = (next: RoomCalendarEvent[]) => {
    setInternalLocalEvents(next);
    saveRoomEvents(next);
    onChangeLocalEvents?.(next);
  };

  // Google Calendar (Gmail OAuth)
  const [googleToken, setGoogleToken] = useState<string | null>(
    () => loadStoredGoogleToken()?.accessToken ?? null
  );
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendarSummary[]>(
    []
  );
  const [googleEvents, setGoogleEvents] = useState<SyncedCalendarEvent[]>([]);

  // Múltiples feeds .ics (Gmail secret iCal o iCloud)
  const [feedEvents, setFeedEvents] = useState<SyncedCalendarEvent[]>([]);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Formulario rápido de evento local
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [color, setColor] = useState<RoomCalendarEvent['color']>('blue');

  const onChangeGoogleCalsRef = useRef(onChangeSelectedGoogleCalendars);
  onChangeGoogleCalsRef.current = onChangeSelectedGoogleCalendars;

  const enabledFeeds = useMemo(
    () => calendarFeeds.filter((f) => f.enabled && f.url.trim().length > 0),
    [calendarFeeds]
  );

  const feedsKey = useMemo(
    () =>
      enabledFeeds
        .map((f) => `${f.id}|${f.name}|${f.url}|${f.colorHex}`)
        .join(';;'),
    [enabledFeeds]
  );

  const selectedGoogleKey = useMemo(
    () => [...selectedGoogleCalendarIds].sort().join(','),
    [selectedGoogleCalendarIds]
  );

  const enabledFeedsRef = useRef(enabledFeeds);
  enabledFeedsRef.current = enabledFeeds;

  const selectedGoogleIdsRef = useRef(selectedGoogleCalendarIds);
  selectedGoogleIdsRef.current = selectedGoogleCalendarIds;

  // Sincronizar calendarios de Google OAuth
  const syncGoogle = useCallback(
    async (tokenOverride?: string) => {
      const token = tokenOverride ?? googleToken;
      if (!token) {
        setGoogleCalendars([]);
        setGoogleEvents([]);
        return;
      }

      const list = await fetchGoogleCalendarList(token);
      setGoogleCalendars(list);

      let activeIds = selectedGoogleIdsRef.current;
      if (activeIds.length === 0 && list.length > 0) {
        activeIds = list.map((c) => c.id);
        onChangeGoogleCalsRef.current(activeIds);
      }

      const activeCals = list.filter((c) => activeIds.includes(c.id));
      const events = await fetchGoogleCalendarsEvents(token, activeCals);
      setGoogleEvents(events);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [googleToken, selectedGoogleKey]
  );

  // Sincronizar todos los feeds .ics configurados
  const syncFeeds = useCallback(async () => {
    const currentFeeds = enabledFeedsRef.current;
    if (currentFeeds.length === 0) {
      setFeedEvents([]);
      return;
    }

    const settled = await Promise.allSettled(
      currentFeeds.map((feed) =>
        fetchCalendarFeedEvents(feed.url, {
          calendarName: feed.name,
          colorHex: feed.colorHex,
        })
      )
    );

    const merged: SyncedCalendarEvent[] = [];
    const errors: string[] = [];

    settled.forEach((res) => {
      if (res.status === 'fulfilled') {
        merged.push(...res.value);
      } else {
        errors.push(
          res.reason instanceof Error
            ? res.reason.message
            : 'Error al leer un calendario.'
        );
      }
    });

    setFeedEvents(merged);
    if (errors.length > 0) {
      throw new Error(errors[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedsKey]);

  const syncAll = useCallback(
    async (tokenOverride?: string) => {
      const hasGoogle = Boolean(tokenOverride ?? googleToken);
      const hasFeeds = enabledFeedsRef.current.length > 0;
      if (!hasGoogle && !hasFeeds) {
        setGoogleEvents([]);
        setFeedEvents([]);
        setSyncError(null);
        return;
      }

      setIsSyncing(true);
      setSyncError(null);
      try {
        await Promise.all([syncGoogle(tokenOverride), syncFeeds()]);
      } catch (err) {
        setSyncError(
          err instanceof Error
            ? err.message
            : 'No se pudieron sincronizar algunos calendarios.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [googleToken, syncFeeds, syncGoogle]
  );

  useEffect(() => {
    void syncAll();
    const interval = window.setInterval(() => {
      void syncAll();
    }, 15 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [syncAll]);

  const handleConnectGmail = async () => {
    if (!googleClientId.trim()) {
      onOpenSettings();
      return;
    }

    setIsSyncing(true);
    setSyncError(null);
    try {
      const session = await connectGoogleCalendar(googleClientId, true);
      setGoogleToken(session.accessToken);
      await syncAll(session.accessToken);
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión con Gmail.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDisconnectGmail = () => {
    clearStoredGoogleToken();
    setGoogleToken(null);
    setGoogleCalendars([]);
    setGoogleEvents([]);
  };

  const toggleGoogleCalendar = (calId: string) => {
    const exists = selectedGoogleCalendarIds.includes(calId);
    const next = exists
      ? selectedGoogleCalendarIds.filter((id) => id !== calId)
      : [...selectedGoogleCalendarIds, calId];
    onChangeSelectedGoogleCalendars(next);
  };

  const monthLabel = viewMonth.toLocaleDateString('es-MX', {
    month: 'long',
    year: 'numeric',
  });

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const jsDay = firstDay.getDay();
    const leadingBlanks = jsDay === 0 ? 6 : jsDay - 1;

    const cells: Array<{ day: number | null; key: string }> = [];
    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ day: null, key: `blank-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateObj = new Date(year, month, d);
      cells.push({ day: d, key: toDateKey(dateObj) });
    }
    return cells;
  }, [viewMonth]);

  const eventsByDate = useMemo(() => {
    const combined: UnifiedEvent[] = [
      ...googleEvents.map((ev) => ({
        id: ev.id,
        date: ev.date,
        time: ev.time,
        title: ev.title,
        location: ev.location,
        colorHex: ev.colorHex,
        calendarName: ev.calendarName,
        source: 'google' as const,
      })),
      ...feedEvents.map((ev) => ({
        id: ev.id,
        date: ev.date,
        time: ev.time,
        title: ev.title,
        location: ev.location,
        colorHex: ev.colorHex,
        calendarName: ev.calendarName,
        source: 'ical' as const,
      })),
      ...localEvents.map((ev) => ({
        id: ev.id,
        date: ev.date,
        time: ev.time,
        title: ev.title,
        colorHex: LOCAL_COLOR_HEX[ev.color],
        calendarName: 'Cuarto',
        source: 'local' as const,
      })),
    ];

    const map = new Map<string, UnifiedEvent[]>();
    for (const ev of combined) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
    }
    return map;
  }, [feedEvents, googleEvents, localEvents]);

  const selectedDayEvents = eventsByDate.get(selectedDateKey) ?? [];

  const selectedDateFormatted = useMemo(() => {
    const [y, m, d] = selectedDateKey.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    if (selectedDateKey === todayKey) return 'Hoy';
    return dt.toLocaleDateString('es-MX', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }, [selectedDateKey, todayKey]);

  const handleAddEvent = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) return;

    const next: RoomCalendarEvent[] = [
      ...localEvents,
      {
        id: `${Date.now()}`,
        date: selectedDateKey,
        time,
        title: cleaned,
        color,
      },
    ];
    updateLocalEvents(next);
    setTitle('');
    setTime('');
    setAdding(false);
  };

  const handleDeleteLocalEvent = (id: string) => {
    const next = localEvents.filter((ev) => ev.id !== id);
    updateLocalEvents(next);
  };

  const hasAnyExternal = Boolean(googleToken) || calendarFeeds.length > 0;

  return (
    <div className="cal-card-inner">
      <div className="hub-card-header">
        <div className="hub-card-title">
          <CalendarDays size={18} />
          <h2>Calendarios</h2>
          {googleToken && (
            <span className="cal-gmail-badge">
              <Mail size={12} />
              Gmail conectado
            </span>
          )}
        </div>

        <div className="cal-header-right">
          {!googleToken ? (
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              disabled={isSyncing}
              onClick={() => void handleConnectGmail()}
            >
              <Mail size={13} />
              {googleClientId.trim() ? 'Conectar Gmail' : 'Vincular Gmail'}
            </button>
          ) : (
            <button
              type="button"
              className="hub-card-link-btn"
              onClick={handleDisconnectGmail}
              title="Desconectar sesión de Gmail"
            >
              <LogOut size={13} />
              Salir Gmail
            </button>
          )}

          {hasAnyExternal && (
            <button
              type="button"
              className="hub-card-link-btn"
              onClick={() => void syncAll()}
              disabled={isSyncing}
            >
              <RefreshCw size={13} className={isSyncing ? 'spin' : ''} />
              Sincronizar
            </button>
          )}

          <button
            type="button"
            className="hub-card-link-btn"
            onClick={onOpenSettings}
            title="Administrar calendarios"
          >
            <Settings2 size={14} />
          </button>
        </div>
      </div>

      {/* Filtros de múltiples calendarios (Gmail OAuth + Enlaces privados .ics) */}
      {(googleCalendars.length > 0 || calendarFeeds.length > 0) && (
        <div className="cal-sources-strip" aria-label="Calendarios vinculados">
          {googleCalendars.map((cal) => {
            const active = selectedGoogleCalendarIds.includes(cal.id);
            return (
              <button
                key={cal.id}
                type="button"
                className={`cal-source-chip ${active ? 'is-active' : ''}`}
                onClick={() => toggleGoogleCalendar(cal.id)}
              >
                <span
                  className="cal-source-dot"
                  style={{ backgroundColor: cal.backgroundColor }}
                />
                <span>{cal.summary}</span>
              </button>
            );
          })}

          {calendarFeeds.map((feed) => (
            <button
              key={feed.id}
              type="button"
              className={`cal-source-chip ${feed.enabled ? 'is-active' : ''}`}
              onClick={() => onToggleFeedEnabled(feed.id)}
            >
              <span
                className="cal-source-dot"
                style={{ backgroundColor: feed.colorHex }}
              />
              <span>{feed.name}</span>
            </button>
          ))}
        </div>
      )}

      {syncError && (
        <div className="cal-sync-error" role="alert">
          <span>{syncError}</span>
          <button
            type="button"
            className="hub-card-link-btn"
            onClick={onOpenSettings}
          >
            Configurar
          </button>
        </div>
      )}

      <div className="cal-layout">
        {/* Cuadrícula mensual */}
        <div className="cal-grid-wrap">
          <div className="cal-month-bar">
            <strong className="cal-month-title">{monthLabel}</strong>
            <div className="cal-month-nav">
              <button
                type="button"
                className="cal-nav-btn"
                aria-label="Mes anterior"
                onClick={() =>
                  setViewMonth(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                  )
                }
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="cal-today-btn"
                onClick={() => {
                  setViewMonth(
                    new Date(today.getFullYear(), today.getMonth(), 1)
                  );
                  setSelectedDateKey(todayKey);
                }}
              >
                Hoy
              </button>
              <button
                type="button"
                className="cal-nav-btn"
                aria-label="Mes siguiente"
                onClick={() =>
                  setViewMonth(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                  )
                }
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div className="cal-weekdays">
            {WEEKDAYS.map((day, idx) => (
              <span key={`${day}-${idx}`}>{day}</span>
            ))}
          </div>

          <div className="cal-days-grid">
            {calendarCells.map((cell) => {
              if (cell.day === null) {
                return <span key={cell.key} className="cal-day-blank" />;
              }
              const isToday = cell.key === todayKey;
              const isSelected = cell.key === selectedDateKey;
              const dayEvents = eventsByDate.get(cell.key) ?? [];

              return (
                <button
                  key={cell.key}
                  type="button"
                  className={`cal-day-cell ${isToday ? 'is-today' : ''} ${
                    isSelected ? 'is-selected' : ''
                  }`}
                  onClick={() => setSelectedDateKey(cell.key)}
                >
                  <span>{cell.day}</span>
                  {dayEvents.length > 0 && (
                    <span className="cal-dots-row" aria-hidden="true">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <i
                          key={ev.id}
                          className="cal-dot"
                          style={{
                            backgroundColor: isSelected ? '#FFFFFF' : ev.colorHex,
                          }}
                        />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Agenda del día seleccionado */}
        <div className="cal-agenda-wrap">
          <div className="cal-agenda-header">
            <strong>Agenda · {selectedDateFormatted}</strong>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={() => setAdding((prev) => !prev)}
            >
              <Plus size={14} />
              {adding ? 'Cerrar' : 'Evento'}
            </button>
          </div>

          {adding && (
            <form className="cal-add-form" onSubmit={handleAddEvent}>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título (ej. Clase, Gym, Cena...)"
                maxLength={60}
                required
              />
              <div className="cal-add-row">
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  aria-label="Hora opcional"
                />
                <div className="cal-color-dots">
                  {EVENT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`cal-color-pick cal-dot-${c} ${
                        color === c ? 'is-picked' : ''
                      }`}
                      aria-label={`Color ${c}`}
                      onClick={() => setColor(c)}
                    />
                  ))}
                </div>
                <button type="submit" className="btn btn-primary btn-sm">
                  Guardar
                </button>
              </div>
            </form>
          )}

          {selectedDayEvents.length === 0 ? (
            <p className="cal-empty-note">
              Sin eventos programados para {selectedDateFormatted.toLowerCase()}.
            </p>
          ) : (
            <ul className="cal-events-list">
              {selectedDayEvents.map((ev) => (
                <li key={ev.id} className="cal-event-item">
                  <span
                    className="cal-event-bar"
                    style={{ backgroundColor: ev.colorHex }}
                  />
                  <div className="cal-event-copy">
                    <div className="cal-event-title-row">
                      <strong>{ev.title}</strong>
                      <span
                        className="cal-source-pill"
                        style={{
                          color: ev.colorHex,
                          borderColor: `${ev.colorHex}44`,
                          backgroundColor: `${ev.colorHex}18`,
                        }}
                      >
                        {ev.calendarName}
                      </span>
                    </div>
                    <span>
                      {ev.time || 'Todo el día'}
                      {ev.location ? (
                        <>
                          {' · '}
                          <MapPin size={10} className="inline-cal-pin" />{' '}
                          {ev.location}
                        </>
                      ) : null}
                    </span>
                  </div>
                  {ev.source === 'local' && (
                    <button
                      type="button"
                      className="hub-task-del"
                      aria-label="Eliminar evento"
                      onClick={() => handleDeleteLocalEvent(ev.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
