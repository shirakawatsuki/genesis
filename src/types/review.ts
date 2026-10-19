import type { ID, ISODateTime, LocalizedText } from './common';

export type ReviewTarget = 'salon' | 'master';

export interface Review {
  id: ID;
  target_type: ReviewTarget;
  target_id: ID;
  author: string;
  rating: number;
  /** отзывы из демо-данных переведены; написанные клиентом — строкой на его языке */
  text: LocalizedText | string;
  created_at: ISODateTime;
  /** услуга, после которой оставлен отзыв (необязательно) */
  service_name: string | null;
}
