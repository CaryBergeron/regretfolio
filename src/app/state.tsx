import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Me } from '../shared';
import { api, ApiError } from './api';

type Theme = 'light' | 'dark' | 'system';

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme; else root.dataset.theme = theme;
  try { localStorage.setItem('rf-theme', theme); } catch { /* storage may be unavailable */ }
}

export const effectiveDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
};

type Ctx = {
  me: Me | null; loading: boolean;
  refreshMe: () => Promise<void>;
  setTheme: (t: Theme) => void;
  toast: (msg: string) => void;
};
const AppCtx = createContext<Ctx>(null!);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const refreshMe = useCallback(async () => {
    try {
      const m = await api<Me>('/me');
      setMe(m);
      applyTheme(m.theme);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setMe(null); else throw e;
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refreshMe().catch(() => setLoading(false)); }, [refreshMe]);

  const setTheme = useCallback((t: Theme) => {
    applyTheme(t);
    setMe((m) => (m ? { ...m, theme: t } : m));
    api('/me', { method: 'PATCH', body: { theme: t } }).catch(() => {});
  }, []);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  return (
    <AppCtx.Provider value={{ me, loading, refreshMe, setTheme, toast }}>
      {children}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </AppCtx.Provider>
  );
}
