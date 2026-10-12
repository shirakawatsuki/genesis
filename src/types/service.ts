import type { Category, ID, KZT } from './common';

export interface Service {
  id: ID;
  /** null — услуга частного мастера */
  salon_id: ID | null;
  category: Category;
  name: string;
  description: string;
  duration_min: number;
  price: KZT;
  /** депозит при записи, 0 — без предоплаты */
  prepay_amount: KZT;
  master_ids: ID[];
  is_active: boolean;
}
