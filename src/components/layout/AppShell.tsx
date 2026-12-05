import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ChevronDown,
  Dumbbell,
  LayoutGrid,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shirt,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getInitials } from '../../lib/pinAuth';
import './AppShell.css';

const CLOSET_PATHS = [
  '/closet/inicio',
  '/closet',
  '/outfits',
  '/generator',
  '/registro',
];

function isClosetRoute(pathname: string): boolean {
  return CLOSET_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'MiHub',
  '/configuracion': 'Configuración',
  '/closet/inicio': 'MiCloset',
  '/closet': 'MiCloset · Prendas',
  '/outfits': 'MiCloset · Outfits',
  '/generator': 'MiCloset · Generador',
  '/registro': 'MiCloset · Registro',
  '/gym': 'MiGym',
  '/stats': 'Estadísticas',
};

const MENU_HIDDEN_STORAGE_KEY = 'mihub_menu_hidden';

function readInitialMenuHidden(): boolean {
  try {
    return window.localStorage.getItem(MENU_HIDDEN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function AppShell() {
  const { profile, session, signOut } = useAuth();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [menuHidden, setMenuHidden] = useState<boolean>(readInitialMenuHidden);
  const menuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const toggleMenuHidden = () => {
    setMenuHidden((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MENU_HIDDEN_STORAGE_KEY, String(next));
      } catch {
        // Ignorar errores de almacenamiento privado
      }
      return next;
    });
  };

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        toggleMenuHidden();
      }
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const closetActive = isClosetRoute(location.pathname);
  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'MiHub';
  const displayName = profile?.display_name ?? 'Usuario';
  const userEmail = session?.user.email ?? 'Cuenta privada';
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

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    await signOut();
    navigate('/welcome', { replace: true });
  };

  return (
    <div className={`app-shell ${menuHidden ? 'is-menu-hidden' : ''}`}>
      {/* Botón flotante para volver a mostrar el menú cuando está escondido */}
      {menuHidden && (
        <button
          type="button"
          className="menu-reveal-btn"
          onClick={toggleMenuHidden}
          aria-label="Mostrar menú"
          title="Mostrar menú (Ctrl+B)"
        >
          <PanelLeftOpen size={17} strokeWidth={2} />
          <span>Menú</span>
        </button>
      )}

      {/* Barra lateral fija en iPad horizontal y computadora */}
      <aside
        className="app-sidebar"
        aria-label="Navegación principal de MiHub"
        aria-hidden={menuHidden}
      >
        <div className="sidebar-brand">
          <div className="sidebar-brand-left">
            <div className="brand-mark" aria-hidden="true">
              <LayoutGrid size={18} strokeWidth={2.1} />
            </div>
            <div className="brand-text">
              <span className="brand-name">MiHub</span>
              <span className="brand-version">Panel Personal</span>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={toggleMenuHidden}
            aria-label="Esconder menú"
            title="Esconder menú (Ctrl+B)"
          >
            <PanelLeftClose size={17} strokeWidth={1.9} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {/* 1. PRINCIPAL */}
          <div className="sidebar-group">
            <span className="sidebar-section-label">Principal</span>
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `sidebar-link ${isActive ? 'is-active' : ''}`
              }
            >
              <LayoutGrid size={19} strokeWidth={1.85} />
              <span>Panel Principal</span>
            </NavLink>
            <NavLink
              to="/configuracion"
              className={({ isActive }) =>
                `sidebar-link ${isActive ? 'is-active' : ''}`
              }
            >
              <Settings size={19} strokeWidth={1.85} />
              <span>Configuración</span>
            </NavLink>
          </div>

          <hr className="sidebar-divider" />

          {/* 2. MÓDULOS (MiCloset en azul · MiGym en verde) */}
          <div className="sidebar-group">
            <span className="sidebar-section-label">Módulos</span>
            <NavLink
              to="/closet/inicio"
              className={`sidebar-link sidebar-link-closet ${
                closetActive ? 'is-active' : ''
              }`}
            >
              <span className="module-icon-badge badge-closet" aria-hidden="true">
                <Shirt size={15} strokeWidth={2.1} />
              </span>
              <span>MiCloset</span>
            </NavLink>
            <NavLink
              to="/gym"
              className={({ isActive }) =>
                `sidebar-link sidebar-link-gym ${isActive ? 'is-active' : ''}`
              }
            >
              <span className="module-icon-badge badge-gym" aria-hidden="true">
                <Dumbbell size={15} strokeWidth={2.1} />
              </span>
              <span>MiGym</span>
            </NavLink>
          </div>

          <hr className="sidebar-divider" />

          {/* 3. ANÁLISIS */}
          <div className="sidebar-group">
            <span className="sidebar-section-label">Análisis</span>
            <NavLink
              to="/stats"
              className={({ isActive }) =>
                `sidebar-link ${isActive ? 'is-active' : ''}`
              }
            >
              <BarChart3 size={19} strokeWidth={1.85} />
              <span>Estadísticas</span>
            </NavLink>
          </div>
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
              <span className="profile-sub">{userEmail}</span>
            </span>
          </div>
          <button
            type="button"
            className="sidebar-action-btn sidebar-action-danger"
            onClick={() => void handleSignOut()}
          >
            <LogOut size={15} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Columna principal */}
      <div className="app-main-column">
        {/* Barra superior móvil */}
        <header className="mobile-topbar">
          <div className="mobile-topbar-left">
            <span className="mobile-brand-dot" aria-hidden="true">
              <LayoutGrid size={15} strokeWidth={2.1} />
            </span>
            <span className="mobile-topbar-title">{currentTitle}</span>
          </div>

          <div className="mobile-topbar-actions">
            <button
              type="button"
              className="mobile-hide-menu-btn"
              onClick={toggleMenuHidden}
              aria-label="Esconder menú"
              title="Esconder menú"
            >
              <PanelLeftClose size={16} strokeWidth={1.9} />
            </button>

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
                  <span>{userEmail}</span>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className="user-menu-item"
                  onClick={() => handleGoTo('/configuracion')}
                >
                  <Settings size={16} />
                  <span>Configuración</span>
                </button>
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
                  className="user-menu-item user-menu-item-danger"
                  onClick={() => void handleSignOut()}
                >
                  <LogOut size={16} />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            )}
          </div>
          </div>
        </header>

        {/* Contenido dinámico */}
        <main className="app-content">
          <div className="page-container">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Navegación móvil inferior */}
      <nav className="mobile-bottom-nav" aria-label="Navegación inferior de MiHub">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `bottom-nav-item ${isActive ? 'is-active' : ''}`
          }
        >
          <LayoutGrid size={21} strokeWidth={1.85} />
          <span className="bottom-nav-label">MiHub</span>
        </NavLink>

        <NavLink
          to="/closet/inicio"
          className={`bottom-nav-item bottom-nav-closet ${
            closetActive ? 'is-active' : ''
          }`}
        >
          <Shirt size={21} strokeWidth={1.85} />
          <span className="bottom-nav-label">MiCloset</span>
        </NavLink>

        <NavLink
          to="/gym"
          className={({ isActive }) =>
            `bottom-nav-item bottom-nav-gym ${isActive ? 'is-active' : ''}`
          }
        >
          <Dumbbell size={21} strokeWidth={1.85} />
          <span className="bottom-nav-label">MiGym</span>
        </NavLink>

        <NavLink
          to="/stats"
          className={({ isActive }) =>
            `bottom-nav-item ${isActive ? 'is-active' : ''}`
          }
        >
          <BarChart3 size={21} strokeWidth={1.85} />
          <span className="bottom-nav-label">Análisis</span>
        </NavLink>

        <NavLink
          to="/configuracion"
          className={({ isActive }) =>
            `bottom-nav-item ${isActive ? 'is-active' : ''}`
          }
        >
          <Settings size={21} strokeWidth={1.85} />
          <span className="bottom-nav-label">Config</span>
        </NavLink>
      </nav>
    </div>
  );
}
