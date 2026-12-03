import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarCheck2,
  ChevronDown,
  Home,
  Layers,
  Shirt,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import './AppShell.css';

interface NavItem {
  to: string;
  label: string;
  mobileLabel: string;
  icon: typeof Home;
  end?: boolean;
}

const PRIMARY_NAV: NavItem[] = [
  { to: '/', label: 'Inicio', mobileLabel: 'Inicio', icon: Home, end: true },
  { to: '/closet', label: 'Mi clóset', mobileLabel: 'Mi clóset', icon: Shirt },
  { to: '/outfits', label: 'Outfits', mobileLabel: 'Outfits', icon: Layers },
  {
    to: '/generator',
    label: '¿Qué me pongo hoy?',
    mobileLabel: 'Generador',
    icon: Sparkles,
  },
  {
    to: '/registro',
    label: 'Registro',
    mobileLabel: 'Registro',
    icon: CalendarCheck2,
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Inicio',
  '/closet': 'Mi clóset',
  '/outfits': 'Outfits',
  '/generator': '¿Qué me pongo hoy?',
  '/registro': 'Registro',
  '/stats': 'Estadísticas',
};

export function AppShell() {
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'MiCloset';

  useEffect(() => {
    setUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!userMenuOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setUserMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [userMenuOpen]);

  const handleGoTo = (path: string) => {
    setUserMenuOpen(false);
    navigate(path);
  };

  return (
    <div className="app-shell">
      {/* Barra lateral fija en computadora y tablets horizontales */}
      <aside className="app-sidebar" aria-label="Navegación principal">
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">
            <Shirt size={18} strokeWidth={2} />
          </div>
          <div className="brand-text">
            <span className="brand-name">MiCloset</span>
            <span className="brand-version">Digital Closet V1.0</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <span className="sidebar-section-label">Principal</span>
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `sidebar-link ${isActive ? 'is-active' : ''}`
                }
              >
                <Icon size={19} strokeWidth={1.85} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          <span className="sidebar-section-label sidebar-section-spaced">
            Análisis y perfil
          </span>
          <NavLink
            to="/stats"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? 'is-active' : ''}`
            }
          >
            <BarChart3 size={19} strokeWidth={1.85} />
            <span>Estadísticas</span>
          </NavLink>
          <NavLink
            to="/welcome"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? 'is-active' : ''}`
            }
          >
            <Users size={19} strokeWidth={1.85} />
            <span>Perfiles y acceso</span>
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-profile-card"
            onClick={() => handleGoTo('/welcome')}
          >
            <span className="profile-avatar" aria-hidden="true">
              <UserRound size={17} strokeWidth={2} />
            </span>
            <span className="profile-meta">
              <span className="profile-name">Sin perfil activo</span>
              <span className="profile-sub">Multiusuario en Etapa 3</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Columna principal */}
      <div className="app-main-column">
        {/* Barra superior móvil con título y menú de usuario */}
        <header className="mobile-topbar">
          <div className="mobile-topbar-left">
            <span className="mobile-brand-dot" aria-hidden="true">
              <Shirt size={15} strokeWidth={2.1} />
            </span>
            <span className="mobile-topbar-title">{currentTitle}</span>
          </div>

          <div className="user-menu-wrapper" ref={menuRef}>
            <button
              type="button"
              className="user-menu-trigger"
              aria-expanded={userMenuOpen}
              aria-haspopup="menu"
              aria-label="Abrir menú de usuario y estadísticas"
              onClick={() => setUserMenuOpen((prev) => !prev)}
            >
              <span className="profile-avatar profile-avatar-sm" aria-hidden="true">
                <UserRound size={15} strokeWidth={2} />
              </span>
              <ChevronDown
                size={15}
                className={`chevron-icon ${userMenuOpen ? 'is-open' : ''}`}
              />
            </button>

            {userMenuOpen && (
              <div className="user-menu-popover" role="menu">
                <div className="user-menu-header">
                  <strong>Menú de usuario</strong>
                  <span>Perfiles seguros en Etapa 3</span>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className="user-menu-item"
                  onClick={() => handleGoTo('/stats')}
                >
                  <BarChart3 size={16} />
                  <span>Estadísticas</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="user-menu-item"
                  onClick={() => handleGoTo('/welcome')}
                >
                  <Users size={16} />
                  <span>Pantalla de bienvenida / Perfiles</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Contenido dinámico de cada pantalla */}
        <main className="app-content">
          <div className="page-container">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Navegación móvil inferior (5 accesos exactos) */}
      <nav className="mobile-bottom-nav" aria-label="Navegación inferior">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `bottom-nav-item ${isActive ? 'is-active' : ''}`
              }
            >
              <Icon size={21} strokeWidth={1.85} />
              <span className="bottom-nav-label">{item.mobileLabel}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
