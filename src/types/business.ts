import type { ID, ISODate, ISODateTime, KZT, LocalizedText, TimeRange } from './common';

export interface BusinessStats {
  period_from: ISODate;
  period_to: ISODate;
  bookings_total: number;
  bookings_completed: number;
  bookings_cancelled: number;
  bookings_no_show: number;
  revenue: KZT;
  no_show_rate: number;
  /** депозиты, которые остались у мастера при неявке / поздней отмене */
  prepay_saved: KZT;
  avg_check: KZT;
  by_day: Array<{ date: ISODate; bookings: number; revenue: KZT }>;
  top_services: Array<{ service_id: ID; name: LocalizedText; count: number; revenue: KZT }>;
}

export interface Client {
  phone: string;
  name: string;
  visits: number;
  no_shows: number;
  total_spent: KZT;
  last_visit_at: ISODateTime | null;
  next_visit_at: ISODateTime | null;
  /** не был больше 45 дней */
  is_lapsed: boolean;
}

/** История клиента у мастера или салона */
export interface ClientHistory {
  phone: string;
  name: string;
  visits: number;
  no_shows: number;
  cancelled: number;
  total_spent: KZT;
  avg_check: KZT;
  first_visit_at: ISODateTime | null;
  last_visit_at: ISODateTime | null;
  next_visit_at: ISODateTime | null;
  favorite_services: Array<{ service_id: string; name: import('./common').LocalizedText; count: number; revenue: KZT }>;
  bookings: import('./booking').BookingExpanded[];
}

/** Фильтры списка записей в кабинете */
export interface BusinessBookingsQuery {
  from: string;
  to: string;
  master_id?: string;
  status?: import('./booking').BookingStatus;
  service_id?: string;
  category?: import('./common').Category;
  /** имя или телефон клиента */
  q?: string;
}

export interface Schedule {
  master_id: ID;
  working_days: number[];
  working_hours: TimeRange;
  break_hours: TimeRange | null;
}
