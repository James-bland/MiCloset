import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LayoutGrid, Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { PwaStatusBanner } from './components/pwa/PwaStatusBanner';
import { RoomHubPage } from './features/hub/RoomHubPage';
import { SettingsPage } from './features/hub/SettingsPage';
import { ClosetLayout } from './features/closet/ClosetLayout';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ClosetPage } from './features/closet/ClosetPage';
import { OutfitsPage } from './features/outfits/OutfitsPage';
import { GeneratorPage } from './features/generator/GeneratorPage';
import { UsagePage } from './features/usage/UsagePage';
import { StatsPage } from './features/stats/StatsPage';
import { GymPage } from './features/gym/GymPage';
import { WelcomePage } from './features/auth/WelcomePage';

function FullScreenLoader() {
  return (
    <main
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '12px',
        color: 'var(--color-text-secondary)',
      }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 14,
          background: 'var(--color-text-primary)',
          color: '#ffffff',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <LayoutGrid size={22} />
      </div>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          fontSize: '0.9rem',
        }}
      >
        <Loader2 size={16} className="spin" />
        <span>Cargando MiHub...</span>
      </div>
    </main>
  );
}

function WelcomeRoute() {
  const { profile, isLoading } = useAuth();
  if (isLoading) return <FullScreenLoader />;
  if (profile) return <Navigate to="/" replace />;
  return <WelcomePage />;
}

function ProtectedShell() {
  const { profile, isLoading } = useAuth();
  if (isLoading) return <FullScreenLoader />;
  if (!profile) return <Navigate to="/welcome" replace />;
  return <AppShell />;
}

export default function App() {
  return (
    <AuthProvider>
      <PwaStatusBanner />
      <HashRouter>
        <Routes>
          <Route path="/welcome" element={<WelcomeRoute />} />
          <Route element={<ProtectedShell />}>
            {/* PRINCIPAL */}
            <Route index element={<RoomHubPage />} />
            <Route path="/hub" element={<Navigate to="/" replace />} />
            <Route path="/configuracion" element={<SettingsPage />} />

            {/* MÓDULO: MiCloset (Azul) */}
            <Route element={<ClosetLayout />}>
              <Route path="/closet/inicio" element={<DashboardPage />} />
              <Route path="/closet" element={<ClosetPage />} />
              <Route path="/outfits" element={<OutfitsPage />} />
              <Route path="/generator" element={<GeneratorPage />} />
              <Route path="/registro" element={<UsagePage />} />
            </Route>

            {/* MÓDULO: MiGym (Verde) */}
            <Route path="/gym" element={<GymPage />} />

            {/* ANÁLISIS */}
            <Route path="/stats" element={<StatsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}
