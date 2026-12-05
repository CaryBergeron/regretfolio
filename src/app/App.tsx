import { SharePage } from './pages/Share';
import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { LegalPage } from './pages/Legal';
import { AdminPage } from './pages/Admin';
import { ProPage } from './pages/Pro';
import { PublicShell } from './components/Layout';
import { LogPage } from './pages/Log';
import { LoginPage } from './pages/Login';
import { RegretsPage } from './pages/Regrets';
import { SettingsPage } from './pages/Settings';
import { useApp } from './state';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { me, loading } = useApp();
  if (loading) return null;
  return me ? <>{children}</> : <Navigate to="/login" replace />;
}

// Start each new page at the top. Back/forward keeps the browser's own scroll
// position, and #links (like /#share) scroll to their section instead.
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const nav = useNavigationType();
  useEffect(() => {
    if (nav !== 'POP' && !hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

export function App() {
  const { me, loading } = useApp();
  return (
    <>
    <ScrollToTop />
    <Routes>
      <Route path="/login" element={!loading && me ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/terms" element={<LegalPage kind="terms" />} />
      <Route path="/privacy" element={<LegalPage kind="privacy" />} />
      <Route path="/disclaimer" element={<LegalPage kind="disclaimer" />} />
      {/* Public sales page: inside the app layout when signed in, standalone otherwise. */}
      <Route path="/r/:id" element={loading ? null : me ? <Layout /> : <PublicShell />}>
        <Route index element={<SharePage />} />
      </Route>
      <Route path="/pro" element={loading ? null : me ? <Layout /> : <PublicShell />}>
        <Route index element={<ProPage />} />
      </Route>
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/log" element={<LogPage />} />
        <Route path="/regrets" element={<RegretsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/admin" element={<AdminPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
