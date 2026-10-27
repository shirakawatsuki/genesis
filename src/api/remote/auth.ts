import { authToken, http, USE_MOCKS } from '../client';
import { storage } from '@/lib/storage';

export interface AuthUser {
  id: string;
  phone: string;
  name: string;
  /** owner — владелец салона, master — частный мастер */
  role: 'client' | 'owner' | 'master';
  salon_id: string | null;
  master_id: string | null;
}

type Listener = (u: AuthUser | null) => void;
const listeners = new Set<Listener>();
const USER = 'auth_user';

/** Вход по номеру телефона (только с бэкендом; на моках кабинет открыт без входа) */
export const auth = {
  /** нужен ли вход: на моках — нет */
  required: !USE_MOCKS,
  user: (): AuthUser | null => (authToken.get() ? storage.get<AuthUser>(USER) ?? null : null),

  /** POST /auth/code — в демо код возвращается в ответе (demo_code) */
  requestCode: (phone: string) => http<{ phone: string; expires_in: number; demo_code: string | null }>('POST', '/auth/code', { body: { phone } }),

  async verify(phone: string, code: string, name?: string): Promise<AuthUser> {
    const r = await http<{ token: string; user: AuthUser }>('POST', '/auth/verify', { body: { phone, code, name } });
    authToken.set(r.token);
    storage.set(USER, r.user);
    listeners.forEach((l) => l(r.user));
    return r.user;
  },

  async logout(): Promise<void> {
    try {
      if (authToken.get()) await http('POST', '/auth/logout');
    } finally {
      authToken.set(null);
      storage.remove(USER);
      listeners.forEach((l) => l(null));
    }
  },

  subscribe(l: Listener) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};
