import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** Адрес сервера: EXPO_PUBLIC_API_URL или extra.apiUrl в app.json (тот же бэкенд, что у сайта) */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || (Constants.expoConfig?.extra?.apiUrl as string | undefined) || 'http://localhost:8000').replace(/\/$/, '');
export const CLIENT: 'ios' | 'android' | 'web' = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';

export class ApiError extends Error {
  constructor(public status: number, public detail: string) {
    super(detail);
  }
}

let token: string | null = null;
let onUnauthorized: () => void = () => undefined;

export function setToken(t: string | null) {
  token = t;
}
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

type Query = Record<string, string | number | boolean | null | undefined>;

export async function http<T>(method: string, path: string, opts: { body?: unknown; query?: Query } = {}): Promise<T> {
  const qs = Object.entries(opts.query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}${qs ? `?${qs}` : ''}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError(0, '');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    const d = data?.detail;
    throw new ApiError(res.status, typeof d === 'string' ? d : Array.isArray(d) ? d.map((x: { msg?: string }) => x.msg).join('; ') : res.statusText);
  }
  return data as T;
}

// ---------------------------------------------------------------- типы ответов (как в src/api сайта)

export type L10n = { ru?: string; kk?: string; en?: string };
export type City = 'almaty' | 'astana';
export type Role = 'client' | 'master' | 'owner';
export type NotifyPrefs = { bookings: boolean; reminders: boolean; promotions: boolean; schedule: boolean; push: boolean };

export interface User {
  id: string;
  phone: string;
  name: string;
  email: string | null;
  role: Role;
  salon_id: string | null;
  master_id: string | null;
  is_admin: boolean;
  city: City | null;
  notify: NotifyPrefs;
  /** фото профиля (data:image/…;base64) */
  avatar?: string | null;
}

export interface Salon {
  id: string;
  name: string;
  city: City;
  address: string;
  rating: number;
  reviews_count: number;
  photos: { gradient?: string[] | null }[];
}

export interface Master {
  id: string;
  salon_id: string | null;
  name: string;
  role: L10n;
  rating: number;
  reviews_count: number;
  bio?: L10n;
  service_ids: string[];
  home_visit: boolean;
  address?: string;
}

export interface Service {
  id: string;
  salon_id: string | null;
  category: string;
  name: L10n;
  description: L10n;
  duration_min: number;
  price: number;
  prepay_amount: number;
  price_unit: 'service' | 'hour';
  master_ids?: string[];
  min_age?: number | null;
  needs_reference?: boolean;
}

export interface SearchItem {
  kind: 'salon' | 'private';
  id: string;
  name: string;
  subtitle: string;
  address: string;
  rating: number;
  reviews_count: number;
  min_price: number;
  home_visit: boolean;
  nearest_slot: { master_id: string; starts_at: string } | null;
  salon: Salon | null;
  master: Master | null;
}

export interface Promotion {
  id: string;
  title: string;
  description: string;
  owner: { kind: 'salon' | 'master' | 'platform'; id: string | null; name: string };
  service_ids: string[];
  weekdays: number[];
  discount_pct: number | null;
  discount_fixed: number | null;
  starts_on: string;
  ends_on: string;
  remaining: number | null;
  state: string;
}

export interface Booking {
  id: string;
  service_id: string;
  master_id: string;
  salon_id: string | null;
  starts_at: string;
  ends_at: string;
  client_name: string;
  phone: string;
  comment: string;
  status: 'confirmed' | 'cancelled' | 'completed' | 'no_show';
  prepay_amount: number;
  prepaid_amount: number;
  payment_status: 'not_required' | 'pending' | 'paid' | 'refunded' | 'kept';
  price: number;
  discount: number;
  price_before: number | null;
  awaiting_confirmation: boolean;
  cancelled_by: 'client' | 'master' | null;
  cancel_reason: string;
  service: Service;
  master: Master;
  salon: Salon | null;
}

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read: boolean;
  created_at: string;
}

export interface Workspace {
  kind: 'salon' | 'private' | 'staff';
  salon: Salon | null;
  masters: Master[];
}

export type Page<T> = { items: T[]; total: number };
export type Slot = { master_id: string; starts_at: string; ends_at: string };
export type DayCount = { date: string; is_working: boolean; count: number };

// ---------------------------------------------------------------- запросы

export const api = {
  login: (login: string, password: string) => http<{ token: string; user: User }>('POST', '/auth/login', { body: { login, password, client: CLIENT } }),
  sendCode: (phone: string) => http<{ phone: string; demo_code: string | null }>('POST', '/auth/code', { body: { phone, purpose: 'login' } }),
  verify: (phone: string, code: string) => http<{ token: string; user: User }>('POST', '/auth/verify', { body: { phone, code, client: CLIENT } }),
  me: () => http<User>('GET', '/auth/me'),
  setAvatar: (avatar: string | null) => http<User>('PUT', '/auth/me/avatar', { body: { avatar } }),
  updateMe: (patch: Partial<Pick<User, 'name' | 'city'>> & { notify?: NotifyPrefs }) => http<User>('PATCH', '/auth/me', { body: patch }),
  logout: () => http<void>('POST', '/auth/logout'),

  search: (city: City) => http<Page<SearchItem>>('GET', '/search', { query: { city, limit: 60, sort: 'rating' } }),
  salon: (id: string) => http<{ salon: Salon; masters: Master[]; services: Service[] }>('GET', `/salons/${id}`),
  master: (id: string) => http<{ master: Master; salon: Salon | null; services: Service[] }>('GET', `/masters/${id}`),
  service: (id: string) => http<Service>('GET', `/services/${id}`),
  promotions: (query: Query) => http<Page<Promotion>>('GET', '/promotions', { query }),
  days: (service_id: string, master_id: string, from: string) => http<DayCount[]>('GET', '/slots/days', { query: { service_id, master_id, from, days: 14 } }),
  slots: (service_id: string, master_id: string, date: string) => http<{ is_working: boolean; slots: Slot[] }>('GET', '/slots', { query: { service_id, master_id, date } }),

  /** prepay=true только для услуг, где предоплата обязательна при записи (демо-оплата, без карты) */
  book: (body: { service_id: string; master_id: string; starts_at: string; client_name: string; phone: string; comment: string; promotion_id: string | null; age_confirmed: boolean; prepay: boolean }) =>
    http<Booking>('POST', '/bookings', { body: { ...body, payment_method: body.prepay ? 'kaspi_qr' : null } }),
  myBookings: () => http<Page<Booking>>('GET', '/bookings'),
  cancel: (id: string, reason: string) => http<{ booking: Booking; deposit_refunded: boolean }>('POST', `/bookings/${id}/cancel`, { body: { reason } }),
  pay: (id: string) => http<Booking>('POST', `/bookings/${id}/pay`, { body: { method: 'kaspi_qr' } }),
  confirm: (id: string) => http<Booking>('POST', `/bookings/${id}/confirm`),
  mark: (id: string, status: 'completed' | 'no_show') => http<Booking>('PATCH', `/bookings/${id}`, { body: { status } }),

  workspace: () => http<Workspace>('GET', '/business/me'),
  dayBookings: (date: string, master_id?: string) => http<Page<Booking>>('GET', '/business/bookings', { query: { from: date, to: date, master_id } }),

  notifications: () => http<{ items: AppNotification[]; unread: number }>('GET', '/notifications'),
  readNotifications: (ids?: string[]) => http<void>('POST', '/notifications/read', { body: ids ? { ids } : {} }),
  registerDevice: (token: string, platform: 'ios' | 'android', lang: string) => http<void>('POST', '/notifications/devices', { body: { token, platform, lang } }),
  removeDevice: (token: string) => http<void>('DELETE', `/notifications/devices/${encodeURIComponent(token)}`),
};
