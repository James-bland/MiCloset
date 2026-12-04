import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  CalendarCheck2,
  ChevronDown,
  Home,
  Layers,
  LogOut,
  Shirt,
  Sparkles,
  Tablet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getInitials } from '../../lib/pinAuth';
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
  const { profile, signOut } = useAuth();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'MiCloset';
  const displayName = profile?.display_name ?? 'Usuario';
  const initials = getInitials(displayName);
  const avatarColor = profile?.avatar_color ?? '#1D1D1F';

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

  const handleSwitchUser = () => {
    setUserMenuOpen(false);
    navigate('/welcome?switch=1');
  };

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    await signOut();
    navigate('/welcome', { replace: true });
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
            Análisis y cuarto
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
            to="/hub"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? 'is-active' : ''}`
            }
          >
            <Tablet size={19} strokeWidth={1.85} />
            <span>Panel iPad · Mi Cuarto</span>
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-profile-summary">
            <span
              className="profile-avatar"
              style={{ backgroundColor: avatarColor }}
              aria-hidden="true"
            >
              {initials}
            </span>
            <span className="profile-meta">
              <span className="profile-name">{displayName}</span>
              <span className="profile-sub">Sesión activa · Privada</span>
            </span>
          </div>
          <div className="sidebar-account-actions">
            <button
              type="button"
              className="sidebar-action-btn"
              onClick={handleSwitchUser}
            >
              <ArrowLeftRight size={15} />
              <span>Cambiar</span>
            </button>
            <button
              type="button"
              className="sidebar-action-btn sidebar-action-danger"
              onClick={() => void handleSignOut()}
            >
              <LogOut size={15} />
              <span>Salir</span>
            </button>
          </div>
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
              aria-label="Abrir menú de usuario"
              onClick={() => setUserMenuOpen((prev) => !prev)}
            >
              <span
                className="profile-avatar profile-avatar-sm"
                style={{ backgroundColor: avatarColor }}
                aria-hidden="true"
              >
                {initials}
              </span>
              <ChevronDown
                size={15}
                className={`chevron-icon ${userMenuOpen ? 'is-open' : ''}`}
              />
            </button>

            {userMenuOpen && (
              <div className="user-menu-popover" role="menu">
                <div className="user-menu-header">
                  <strong>{displayName}</strong>
                  <span>Perfil independiente</span>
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
                  onClick={() => handleGoTo('/hub')}
                >
                  <Tablet size={16} />
                  <span>Panel iPad · Mi Cuarto</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="user-menu-item"
                  onClick={handleSwitchUser}
                >
                  <ArrowLeftRight size={16} />
                  <span>Cambiar de usuario</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="user-menu-item user-menu-item-danger"
                  onClick={() => void handleSignOut()}
                >
                  <LogOut size={16} />
                  <span>Cerrar sesión</span>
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
