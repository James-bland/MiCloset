import { NavLink, Outlet } from 'react-router-dom';
import {
  CalendarCheck2,
  Home,
  Layers,
  Shirt,
  Sparkles,
} from 'lucide-react';
import './ClosetLayout.css';

const CLOSET_TABS = [
  { to: '/closet/inicio', label: 'Resumen', icon: Home, end: true },
  { to: '/closet', label: 'Prendas', icon: Shirt, end: true },
  { to: '/outfits', label: 'Outfits', icon: Layers },
  { to: '/generator', label: '¿Qué me pongo hoy?', icon: Sparkles },
  { to: '/registro', label: 'Registro', icon: CalendarCheck2 },
];

export function ClosetLayout() {
  return (
    <div className="closet-module-wrap">
      <nav className="closet-subnav" aria-label="Navegación de MiCloset">
        <span className="closet-module-pill">
          <Shirt size={14} />
          MiCloset
        </span>
        <div className="closet-subnav-links">
          {CLOSET_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `closet-subnav-link ${isActive ? 'is-active' : ''}`
                }
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <Outlet />
    </div>
  );
}
