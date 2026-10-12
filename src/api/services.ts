import type { Paginated, Service } from '@/types';
import { db } from './db';
import { delay, fail } from './client';

export const services = {
  /** GET /services?salon_id=&master_id=&category= */
  async list(params: { salon_id?: string; master_id?: string; category?: string; include_inactive?: boolean } = {}): Promise<Paginated<Service>> {
    let items = db.services();
    if (!params.include_inactive) items = items.filter((s) => s.is_active);
    if (params.salon_id) items = items.filter((s) => s.salon_id === params.salon_id);
    if (params.master_id) items = items.filter((s) => s.master_ids.includes(params.master_id!));
    if (params.category) items = items.filter((s) => s.category === params.category);
    return delay({ items, total: items.length });
  },

  /** GET /services/{id} */
  async get(id: string): Promise<Service> {
    const s = db.services().find((x) => x.id === id);
    return s ? delay(s) : fail(404, 'Услуга не найдена');
  },
};
