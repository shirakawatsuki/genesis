import { http, USE_MOCKS } from '../client';
import type { LocalizedText } from '@/types';

/** Акции живут на сервере: в демо без сервера их нет (ничего не выдумываем). */
export type PromotionState = 'running' | 'scheduled' | 'ended' | 'exhausted' | 'inactive';

export interface Promotion {
  id: string;
  title: string;
  description: string;
  owner: { kind: 'salon' | 'master' | 'platform'; id: string | null; name: string };
  city: string | null;
  service_ids: string[];
  /** дни недели визита 1–7; пусто — любой */
  weekdays: number[];
  services: Array<{ id: string; name: LocalizedText; price: number }>;
  discount_pct: number | null;
  discount_fixed: number | null;
  starts_on: string;
  ends_on: string;
  max_uses: number | null;
  uses: number;
  remaining: number | null;
  is_active: boolean;
  state: PromotionState;
  stats?: PromotionStats;
  notified?: number;
}

export interface PromotionStats {
  bookings: number;
  completed: number;
  cancelled: number;
  revenue: number;
  discount_total: number;
  avg_check: number;
  new_clients: number;
  uplift: { days: number; during: number; before: number; change: number | null } | null;
}

export interface PromotionInput {
  title: string;
  description: string;
  service_ids: string[];
  weekdays: number[];
  discount_pct: number | null;
  discount_fixed: number | null;
  starts_on: string;
  ends_on: string;
  max_uses: number | null;
  is_active: boolean;
  notify_clients?: boolean;
}

type Page<T> = { items: T[]; total: number };
type Where = { city?: string; salon_id?: string; master_id?: string; service_id?: string; visit_date?: string };

export function discountOf(p: Pick<Promotion, 'discount_pct' | 'discount_fixed'>, price: number): number {
  if (p.discount_pct) return Math.min(price, Math.floor((price * p.discount_pct) / 100));
  return Math.min(price, p.discount_fixed ?? 0);
}

const manage = (base: string) => ({
  list: () => http<Page<Promotion>>('GET', base),
  create: (body: PromotionInput) => http<Promotion>('POST', base, { body }),
  update: (id: string, body: Partial<PromotionInput>) => http<Promotion>('PATCH', `${base}/${id}`, { body }),
  remove: (id: string) => http<void>('DELETE', `${base}/${id}`),
});

export const promotions = {
  available: () => !USE_MOCKS,
  list: (where: Where = {}) => (USE_MOCKS ? Promise.resolve({ items: [], total: 0 } as Page<Promotion>) : http<Page<Promotion>>('GET', '/promotions', { query: where })),
  get: (id: string) => http<Promotion>('GET', `/promotions/${id}`),
  business: manage('/business/promotions'),
  admin: manage('/admin/promotions'),
};
