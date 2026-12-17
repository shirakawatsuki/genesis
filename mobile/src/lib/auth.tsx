import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, setToken, setUnauthorizedHandler, type User } from './api';
import { store } from './store';
import { unregisterPush } from './push';

const KEY = 'token';

type Ctx = {
  ready: boolean;
  user: User | null;
  signIn: (token: string, user: User) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (u: User) => void;
};
const Auth = createContext<Ctx | null>(null);

/** Сессия: токен хранится в защищённом хранилище телефона, пользователь обновляется с сервера при запуске */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const drop = useCallback(async () => {
    setToken(null);
    setUser(null);
    await store.set(KEY, null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void drop());
    (async () => {
      const saved = await store.get(KEY);
      if (saved) {
        setToken(saved);
        try {
          setUser(await api.me());
        } catch (e) {
          // нет сети — пусть войдёт позже; 401 уже сбросил сессию
          if ((e as { status?: number }).status === 401) await drop();
        }
      }
      setReady(true);
    })();
  }, [drop]);

  const signIn = useCallback(async (token: string, u: User) => {
    setToken(token);
    await store.set(KEY, token);
    setUser(u);
  }, []);

  const signOut = useCallback(async () => {
    await unregisterPush().catch(() => undefined);
    await api.logout().catch(() => undefined);
    await drop();
  }, [drop]);

  const value = useMemo(() => ({ ready, user, signIn, signOut, setUser }), [ready, user, signIn, signOut]);
  return <Auth.Provider value={value}>{children}</Auth.Provider>;
}

export function useAuth(): Ctx {
  const v = useContext(Auth);
  if (!v) throw new Error('AuthProvider missing');
  return v;
}
