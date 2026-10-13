import type { City, Master, Paginated, Salon, Service } from '@/types';
import { db } from './db';
import { delay, fail } from './client';

export interface MasterDetails {
  master: Master;
  salon: Salon | null;
  services: Service[];
}

export const masters = {
  /** GET /masters?salon_id=&kind=private&category= */
  async list(params: { city?: City; salon_id?: string; kind?: 'private' | 'salon'; category?: string; sort?: 'rating' } = {}): Promise<Paginated<Master>> {
    let items = db.masters();
    if (!params.salon_id) items = items.filter((m) => m.city === (params.city ?? 'almaty'));
    if (params.salon_id) items = items.filter((m) => m.salon_id === params.salon_id);
    if (params.kind === 'private') items = items.filter((m) => m.salon_id === null);
    if (params.kind === 'salon') items = items.filter((m) => m.salon_id !== null);
    if (params.category) items = items.filter((m) => m.categories.includes(params.category as Master['categories'][number]));
    if (params.sort === 'rating') items = [...items].sort((a, b) => b.rating - a.rating || b.reviews_count - a.reviews_count);
    return delay({ items, total: items.length });
  },

  /** GET /masters/{id} */
  async get(id: string): Promise<MasterDetails> {
    const master = db.masters().find((m) => m.id === id);
    if (!master) return fail(404, 'Мастер не найден');
    return delay({
      master,
      salon: master.salon_id ? db.salons().find((s) => s.id === master.salon_id) ?? null : null,
      services: db.services().filter((s) => s.is_active && s.master_ids.includes(id)),
    });
  },
};
