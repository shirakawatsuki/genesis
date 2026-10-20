import type { Master, Salon } from '@/types';
import type { FavoriteKind } from '../favorites';
import { favorites as local } from '../favorites';
import { authToken, http } from '../client';
import { masterL, salonL } from './l10n';
import { masters, salons } from './catalog';

/**
 * Сердечки работают сразу и без входа (состояние на устройстве, как в мок-версии);
 * после входа избранное ещё и сохраняется на сервере.
 */
export const favorites = {
  async list(): Promise<{ salons: Salon[]; masters: Master[] }> {
    if (authToken.get()) {
      const r = await http<{ salons: Salon[]; masters: Master[] }>('GET', '/me/favorites');
      return { salons: r.salons.map(salonL), masters: r.masters.map(masterL) };
    }
    const f = local.snapshot();
    const [ss, ms] = await Promise.all([
      Promise.all(f.salon_ids.map((id) => salons.get(id).then((d) => d.salon).catch(() => null))),
      Promise.all(f.master_ids.map((id) => masters.get(id).then((d) => d.master).catch(() => null))),
    ]);
    return { salons: ss.filter((x): x is Salon => !!x), masters: ms.filter((x): x is Master => !!x) };
  },

  async toggle(kind: FavoriteKind, id: string): Promise<boolean> {
    const on = await local.toggle(kind, id);
    if (authToken.get()) await http(on ? 'PUT' : 'DELETE', `/me/favorites/${kind}/${id}`).catch(() => undefined);
    return on;
  },

  snapshot: local.snapshot,
  subscribe: local.subscribe,
};
