import type { ID, ISODate, ISODateTime, KZT } from './common';
import type { PaymentMethod, PaymentStatus } from './prepay';

export type BookingStatus = 'confirmed' | 'cancelled' | 'completed' | 'no_show';
export type BookingSource = 'genesis' | 'whatsapp' | 'instagram' | 'walk_in' | 'phone';

export interface Booking {
  id: ID;
  service_id: ID;
  master_id: ID;
  salon_id: ID | null;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
  client_name: string;
  /** нормализованный телефон "+77771234567" */
  phone: string;
  comment: string;
  status: BookingStatus;
  /** идея клиента и фото-референсы (тату, пирсинг). Сейчас data:URL, после бэкенда — URL из POST /uploads */
  reference_text: string;
  reference_photos: string[];
  age_confirmed: boolean;
  /** предоплата внесена (сейчас или раньше — в т. ч. потом возвращена/удержана) */
  prepaid: boolean;
  /** сколько внесено, ₸ */
  prepaid_amount: KZT;
  /** сколько нужно внести по правилу на момент записи, ₸ */
  prepay_amount: KZT;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod | null;
  /** сколько раз запись переносили (бесплатно — один раз) */
  reschedule_count: number;
  price: KZT;
  source: BookingSource;
  created_at: ISODateTime;
  /** мастер ещё не подтвердил запись (у него выключено автоподтверждение) — только с сервером */
  awaiting_confirmation?: boolean;
  /** кто отменил: client | master | system */
  cancelled_by?: 'client' | 'master' | 'system' | null;
  cancel_reason?: string;
  promotion_id?: ID | null;
  /** скидка по акции, ₸ (price — уже со скидкой) */
  discount?: KZT;
  price_before?: KZT | null;
}

/** Тело POST /bookings */
export interface BookingCreate {
  service_id: ID;
  /** "any" — любой свободный мастер, бэкенд сам назначит */
  master_id: ID | 'any';
  starts_at: ISODateTime;
  client_name: string;
  phone: string;
  comment?: string;
  /** true — клиент оплатил предоплату (демо), false — «оплачу позже» (статус pending) */
  prepay: boolean;
  payment_method?: PaymentMethod;
  reference_text?: string;
  reference_photos?: string[];
  /** клиент подтвердил возраст (обязательно, если у услуги min_age) */
  age_confirmed?: boolean;
  /** акция: сервер пересчитает цену и займёт место в лимите акции */
  promotion_id?: string | null;
}

/** Тело PATCH /bookings/{id} */
export interface BookingUpdate {
  starts_at?: ISODateTime;
  status?: BookingStatus;
}

export interface Slot {
  master_id: ID;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
}

export interface DaySlots {
  date: ISODate;
  /** мастер работает в этот день */
  is_working: boolean;
  slots: Slot[];
}

export interface NearestSlot {
  master_id: ID;
  starts_at: ISODateTime;
}

/** Запись со связанными сущностями — ответ GET /bookings?expand=true */
export interface BookingExpanded extends Booking {
  service: import('./service').Service;
  master: import('./master').Master;
  salon: import('./salon').Salon | null;
}

/** Закрытое время мастера: выходной, отпуск, личные дела — в эти часы записи нет */
export interface TimeOff {
  id: ID;
  master_id: ID;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
  reason: string;
}
