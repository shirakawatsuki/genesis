import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { storage } from '@/lib/storage';
import { api } from '@/api';

export type ViewMode = 'client' | 'master';

const Ctx = createContext<{ mode: ViewMode; setMode: (m: ViewMode) => void }>({ mode: 'client', setMode: () => {} });

export function ViewModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ViewMode>(() => (storage.get<ViewMode>('view_mode') === 'master' ? 'master' : 'client'));
  const setMode = useCallback((m: ViewMode) => {
    setModeState(m);
    storage.set('view_mode', m);
  }, []);
  const value = useMemo(() => ({ mode, setMode }), [mode, setMode]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useViewMode = () => useContext(Ctx);

/**
 * Режим шапки и нижней навигации. С сервером роль задаёт аккаунт, поэтому режим следует за страницей:
 * кабинет (/dashboard) — меню мастера, остальное — клиентское. В демо без сервера — ручной переключатель.
 */
export function useNavMode(pathname: string): ViewMode {
  const { mode } = useViewMode();
  if (api.auth.required) return pathname.startsWith('/dashboard') ? 'master' : 'client';
  return mode;
}
