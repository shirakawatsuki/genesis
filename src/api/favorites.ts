import type { Master, Salon } from '@/types';
import { db } from './db';
import { delay } from './client';
import { storage } from '@/lib/storage';

export type FavoriteKind = 'salon' | 'master';
interface FavState {
  salon_ids: string[];
  master_ids: string[];
}
const KEY = 'favorites';
const read = (): FavState => storage.get<FavState>(KEY) ?? { salon_ids: [], master_ids: [] };

type Listener = (s: FavState) => void;
const listeners = new Set<Listener>();

export const favorites = {
  /** GET /me/favorites */
  async list(): Promise<{ salons: Salon[]; masters: Master[] }> {
    const f = read();
    return delay({
      salons: db.salons().filter((s) => f.salon_ids.includes(s.id)),
      masters: db.masters().filter((m) => f.master_ids.includes(m.id)),
    });
  },

  /** PUT/DELETE /me/favorites/{kind}/{id}. Возвращает новое состояние (true — в избранном). */
  async toggle(kind: FavoriteKind, id: string): Promise<boolean> {
    const f = read();
    const key = kind === 'salon' ? 'salon_ids' : 'master_ids';
    const has = f[key].includes(id);
    f[key] = has ? f[key].filter((x) => x !== id) : [...f[key], id];
    storage.set(KEY, f);
    listeners.forEach((l) => l(f));
    return delay(!has, 120);
  },

  /** синхронный снимок для мгновенной отрисовки сердечек */
  snapshot: read,
  subscribe(l: Listener) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};
