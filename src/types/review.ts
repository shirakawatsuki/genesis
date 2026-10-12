import type { ID, ISODateTime } from './common';

export type ReviewTarget = 'salon' | 'master';

export interface Review {
  id: ID;
  target_type: ReviewTarget;
  target_id: ID;
  author: string;
  rating: number;
  text: string;
  created_at: ISODateTime;
  /** услуга, после которой оставлен отзыв (необязательно) */
  service_name: string | null;
}
