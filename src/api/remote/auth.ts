import { authToken, http, USE_MOCKS } from '../client';
import { storage } from '@/lib/storage';
import type { City } from '@/types';

export interface NotifyPrefs {
  bookings: boolean;
  reminders: boolean;
  promotions: boolean;
  schedule: boolean;
  /** дублировать уведомления push-ем в мобильное приложение */
  push: boolean;
}

export interface AuthUser {
  id: string;
  phone: string;
  name: string;
  email?: string | null;
  /** owner — владелец салона, master — частный мастер или мастер салона (тогда есть salon_id) */
  role: 'client' | 'owner' | 'master';
  salon_id: string | null;
  master_id: string | null;
  is_admin?: boolean;
  has_password?: boolean;
  city?: City | null;
  notify?: NotifyPrefs;
  created_at?: string | null;
  /** фото профиля (data:image/…;base64) */
  avatar?: string | null;
}

export type CodePurpose = 'login' | 'register' | 'reset';

export interface RegisterInput {
  phone: string;
  code: string;
  password: string;
  name: string;
  email?: string;
  role: 'client' | 'master';
  city: City;
  categories?: string[];
}

export interface ActivityItem {
  id: number;
  action: string;
  entity: string | null;
  entity_id: string | null;
  meta: Record<string, unknown>;
  created_at: string;
}

type Listener = (u: AuthUser | null) => void;
const listeners = new Set<Listener>();
const USER = 'auth_user';
type TokenOut = { token: string; user: AuthUser };
type CodeSent = { phone: string; expires_in: number; demo_code: string | null };

function signedIn(r: TokenOut): AuthUser {
  authToken.set(r.token);
  return setUser(r.user);
}

function setUser(u: AuthUser): AuthUser {
  storage.set(USER, u);
  listeners.forEach((l) => l(u));
  return u;
}

/** Аккаунты (только с бэкендом; в демо без сервера кабинет открыт без входа) */
export const auth = {
  /** нужен ли вход: на моках — нет */
  required: !USE_MOCKS,
  user: (): AuthUser | null => (authToken.get() ? storage.get<AuthUser>(USER) ?? null : null),

  /** POST /auth/code — в демо код возвращается в ответе (demo_code) */
  requestCode: (phone: string, purpose: CodePurpose = 'login') => http<CodeSent>('POST', '/auth/code', { body: { phone, purpose } }),

  async verify(phone: string, code: string, name?: string): Promise<AuthUser> {
    return signedIn(await http<TokenOut>('POST', '/auth/verify', { body: { phone, code, name } }));
  },

  async login(login: string, password: string): Promise<AuthUser> {
    return signedIn(await http<TokenOut>('POST', '/auth/login', { body: { login, password } }));
  },

  async register(input: RegisterInput): Promise<AuthUser> {
    return signedIn(await http<TokenOut>('POST', '/auth/register', { body: input }));
  },

  forgot: (phone: string) => http<CodeSent>('POST', '/auth/password/forgot', { body: { phone } }),

  async reset(phone: string, code: string, password: string): Promise<AuthUser> {
    return signedIn(await http<TokenOut>('POST', '/auth/password/reset', { body: { phone, code, password } }));
  },

  /** свежие данные аккаунта с сервера (после входа на другом устройстве, смены роли и т. п.) */
  async refresh(): Promise<AuthUser | null> {
    if (!authToken.get()) return null;
    try {
      return setUser(await http<AuthUser>('GET', '/auth/me'));
    } catch (e) {
      if (!authToken.get()) {
        storage.remove(USER);
        listeners.forEach((l) => l(null));
      }
      throw e;
    }
  },

  async update(patch: { name?: string; email?: string; city?: City; notify?: Partial<NotifyPrefs> }): Promise<AuthUser> {
    return setUser(await http<AuthUser>('PATCH', '/auth/me', { body: patch }));
  },

  /** PUT /auth/me/avatar — фото профиля; null — удалить */
  async setAvatar(avatar: string | null): Promise<AuthUser> {
    return setUser(await http<AuthUser>('PUT', '/auth/me/avatar', { body: { avatar } }));
  },

  async changePassword(current_password: string | null, new_password: string): Promise<void> {
    await http('POST', '/auth/me/password', { body: { current_password, new_password } });
    const u = auth.user();
    if (u) setUser({ ...u, has_password: true });
  },

  activity: (offset = 0, limit = 30) => http<ActivityItem[]>('GET', '/auth/me/activity', { query: { offset, limit } }),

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
