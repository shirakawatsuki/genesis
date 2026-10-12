import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { storage } from '@/lib/storage';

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
