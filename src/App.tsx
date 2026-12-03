import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ClosetPage } from './features/closet/ClosetPage';
import { OutfitsPage } from './features/outfits/OutfitsPage';
import { GeneratorPage } from './features/generator/GeneratorPage';
import { UsagePage } from './features/usage/UsagePage';
import { StatsPage } from './features/stats/StatsPage';
import { WelcomePage } from './features/auth/WelcomePage';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="/closet" element={<ClosetPage />} />
          <Route path="/outfits" element={<OutfitsPage />} />
          <Route path="/generator" element={<GeneratorPage />} />
          <Route path="/registro" element={<UsagePage />} />
          <Route path="/stats" element={<StatsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
