import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useSearchParams,
} from 'react-router-dom';
import { Loader2, Shirt } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { PwaStatusBanner } from './components/pwa/PwaStatusBanner';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ClosetPage } from './features/closet/ClosetPage';
import { OutfitsPage } from './features/outfits/OutfitsPage';
import { GeneratorPage } from './features/generator/GeneratorPage';
import { UsagePage } from './features/usage/UsagePage';
import { StatsPage } from './features/stats/StatsPage';
import { WelcomePage } from './features/auth/WelcomePage';
import { RoomHubPage } from './features/hub/RoomHubPage';
import { loadRoomHubConfig } from './services/roomHubService';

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
        <Shirt size={22} />
      </div>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.9rem' }}>
        <Loader2 size={16} className="spin" />
        <span>Cargando MiCloset...</span>
      </div>
    </main>
  );
}

function WelcomeRoute() {
  const { profile, isLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const allowSwitch = searchParams.get('switch') === '1';

  if (isLoading) return <FullScreenLoader />;
  if (profile && !allowSwitch) {
    const startPath = loadRoomHubConfig().defaultToHubOnThisDevice
      ? '/hub'
      : '/';
    return <Navigate to={startPath} replace />;
  }
  return <WelcomePage />;
}

function ProtectedHub() {
  const { profile, isLoading } = useAuth();
  if (isLoading) return <FullScreenLoader />;
  if (!profile) return <Navigate to="/welcome" replace />;
  return <RoomHubPage />;
}

function ProtectedShell() {
  const { profile, isLoading } = useAuth();
  if (isLoading) return <FullScreenLoader />;
  if (!profile) return <Navigate to="/welcome" replace />;
  return <AppShell />;
}

function HomeRoute() {
  const shouldStartInHub =
    loadRoomHubConfig().defaultToHubOnThisDevice &&
    sessionStorage.getItem('micloset-stay-in-closet') !== '1';
  if (shouldStartInHub) {
    return <Navigate to="/hub" replace />;
  }
  return <DashboardPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <PwaStatusBanner />
      <HashRouter>
        <Routes>
          <Route path="/welcome" element={<WelcomeRoute />} />
          <Route path="/hub" element={<ProtectedHub />} />
          <Route element={<ProtectedShell />}>
            <Route index element={<HomeRoute />} />
            <Route path="/closet" element={<ClosetPage />} />
            <Route path="/outfits" element={<OutfitsPage />} />
            <Route path="/generator" element={<GeneratorPage />} />
            <Route path="/registro" element={<UsagePage />} />
            <Route path="/stats" element={<StatsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}
