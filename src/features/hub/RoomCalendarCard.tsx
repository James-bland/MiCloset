import { useMemo, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  loadRoomEvents,
  saveRoomEvents,
  type RoomCalendarEvent,
} from '../../services/roomHubService';
import './RoomCalendarCard.css';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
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

export function RoomCalendarCard() {
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);

  const [viewMonth, setViewMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [events, setEvents] = useState<RoomCalendarEvent[]>(() =>
    loadRoomEvents()
  );

  // Formulario rápido de evento
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [color, setColor] = useState<RoomCalendarEvent['color']>('blue');

  const monthLabel = viewMonth.toLocaleDateString('es-MX', {
    month: 'long',
    year: 'numeric',
  });

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    // Lunes = 0 ... Domingo = 6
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
    const map = new Map<string, RoomCalendarEvent[]>();
    for (const ev of events) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
    }
    return map;
  }, [events]);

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
      ...events,
      {
        id: `${Date.now()}`,
        date: selectedDateKey,
        time,
        title: cleaned,
        color,
      },
    ];
    setEvents(next);
    saveRoomEvents(next);
    setTitle('');
    setTime('');
    setAdding(false);
  };

  const handleDeleteEvent = (id: string) => {
    const next = events.filter((ev) => ev.id !== id);
    setEvents(next);
    saveRoomEvents(next);
  };

  return (
    <section className="hub-card hub-card-calendar" aria-label="Calendario">
      <div className="hub-card-header">
        <div className="hub-card-title">
          <CalendarDays size={18} />
          <h2>Calendario</h2>
        </div>

        <div className="cal-header-right">
          <a
            href="calshow://"
            className="hub-card-link"
            title="Abrir app Calendario en iPad"
          >
            Apple Calendar
            <ExternalLink size={13} />
          </a>
        </div>
      </div>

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
                          className={`cal-dot cal-dot-${ev.color}`}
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
                  <span className={`cal-event-bar cal-dot-${ev.color}`} />
                  <div className="cal-event-copy">
                    <strong>{ev.title}</strong>
                    <span>{ev.time || 'Todo el día'}</span>
                  </div>
                  <button
                    type="button"
                    className="hub-task-del"
                    aria-label="Eliminar evento"
                    onClick={() => handleDeleteEvent(ev.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
