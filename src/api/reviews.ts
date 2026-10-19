import type { Paginated, Review, ReviewTarget } from '@/types';
import { REVIEWS } from '@/data';
import { db } from './db';
import { delay } from './client';
import { dataName } from '@/lib/translit';

export const reviews = {
  /**
   * GET /reviews?target_type=&target_id=&offset=&limit=
   * total — общее число отзывов у салона/мастера (в моке — reviews_count из карточки).
   */
  async list(params: { target_type: ReviewTarget; target_id: string; offset?: number; limit?: number }): Promise<Paginated<Review>> {
    const all = REVIEWS.filter((r) => r.target_type === params.target_type && r.target_id === params.target_id);
    const owner = params.target_type === 'salon' ? db.salons().find((s) => s.id === params.target_id) : db.masters().find((m) => m.id === params.target_id);
    const offset = params.offset ?? 0;
    const limit = params.limit ?? 6;
    return delay({ items: all.slice(offset, offset + limit).map((r) => ({ ...r, author: dataName(r.author) })), total: Math.max(owner?.reviews_count ?? 0, all.length) });
  },
};
