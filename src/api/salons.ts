import type { City, Master, Paginated, Salon, Service } from '@/types';
import { db } from './db';
import { delay, fail } from './client';

export interface SalonDetails {
  salon: Salon;
  masters: Master[];
  services: Service[];
}

export const salons = {
  /** GET /salons */
  async list(params: { city?: City; district?: string; category?: string } = {}): Promise<Paginated<Salon>> {
    let items = db.salons().filter((s) => s.city === (params.city ?? 'almaty'));
    if (params.district) items = items.filter((s) => s.district === params.district);
    if (params.category) items = items.filter((s) => s.categories.includes(params.category as Salon['categories'][number]));
    return delay({ items, total: items.length });
  },

  /** GET /salons/{id} — салон вместе с мастерами и услугами */
  async get(id: string): Promise<SalonDetails> {
    const salon = db.salons().find((s) => s.id === id);
    if (!salon) return fail(404, 'Салон не найден');
    return delay({
      salon,
      masters: db.masters().filter((m) => m.salon_id === id),
      services: db.services().filter((s) => s.salon_id === id && s.is_active),
    });
  },
};
