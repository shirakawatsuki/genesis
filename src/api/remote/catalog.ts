import type { City, DaySlots, Master, NearestSlot, Paginated, Review, ReviewTarget, Salon, SearchFilters, SearchItem, Service } from '@/types';
import type { MasterDetails } from '../masters';
import type { SalonDetails } from '../salons';
import { http } from '../client';
import { currentLang } from '@/lib/locale';
import { dataName } from '@/lib/translit';
import { itemL, masterL, salonL } from './l10n';

export const salons = {
  async list(params: { city?: City; district?: string; category?: string } = {}): Promise<Paginated<Salon>> {
    const r = await http<Paginated<Salon>>('GET', '/salons', { query: params });
    return { ...r, items: r.items.map(salonL) };
  },
  async get(id: string): Promise<SalonDetails> {
    const r = await http<SalonDetails>('GET', `/salons/${id}`);
    return { ...r, salon: salonL(r.salon), masters: r.masters.map(masterL) };
  },
};

export const masters = {
  async list(params: { city?: City; salon_id?: string; kind?: 'private' | 'salon'; category?: string; sort?: 'rating' } = {}): Promise<Paginated<Master>> {
    const r = await http<Paginated<Master>>('GET', '/masters', { query: params });
    return { ...r, items: r.items.map(masterL) };
  },
  async get(id: string): Promise<MasterDetails> {
    const r = await http<MasterDetails>('GET', `/masters/${id}`);
    return { ...r, master: masterL(r.master), salon: r.salon ? salonL(r.salon) : null };
  },
};

export const services = {
  list: (params: { salon_id?: string; master_id?: string; category?: string; include_inactive?: boolean } = {}) => http<Paginated<Service>>('GET', '/services', { query: params }),
  get: (id: string) => http<Service>('GET', `/services/${id}`),
};

export const reviews = {
  async list(params: { target_type: ReviewTarget; target_id: string; offset?: number; limit?: number }): Promise<Paginated<Review>> {
    const r = await http<Paginated<Review>>('GET', '/reviews', { query: params });
    return { ...r, items: r.items.map((x) => ({ ...x, author: dataName(x.author) })) };
  },
};

export const slots = {
  list: (params: { service_id: string; master_id: string | 'any'; date: string; exclude_booking_id?: string }) => http<DaySlots>('GET', '/slots', { query: params }),
  days: (params: { service_id: string; master_id: string | 'any'; from?: string; days?: number; exclude_booking_id?: string }) =>
    http<Array<{ date: string; is_working: boolean; count: number }>>('GET', '/slots/days', { query: params }),
  nearest: (params: { master_id?: string; salon_id?: string; category?: string }) => http<NearestSlot | null>('GET', '/slots/nearest', { query: params }),
};

export const search = {
  async list(f: SearchFilters = {}): Promise<Paginated<SearchItem>> {
    const r = await http<Paginated<SearchItem>>('GET', '/search', { query: { ...f, lang: currentLang() } as Record<string, string | number | boolean | undefined> });
    return { ...r, items: r.items.map(itemL) };
  },
};
