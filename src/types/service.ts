import type { Category, ID, KZT, LocalizedText } from './common';

export interface Service {
  id: ID;
  /** null — услуга частного мастера */
  salon_id: ID | null;
  category: Category;
  name: LocalizedText;
  description: LocalizedText;
  duration_min: number;
  price: KZT;
  /** предоплата при записи, 0 — без предоплаты. Считается по правилу исполнителя (PrepayPolicy) или prepay_override */
  prepay_amount: KZT;
  /** своя сумма предоплаты для этой услуги (кабинет); null — по правилу салона */
  prepay_override?: KZT | null;
  /** service — цена за услугу, hour — цена за час работы (тату-сеанс) */
  price_unit: 'service' | 'hour';
  /** крупная работа: сначала запись на консультацию (consultation_service_id) */
  requires_consultation: boolean;
  consultation_service_id: ID | null;
  /** минимальный возраст клиента; null — без ограничений */
  min_age: number | null;
  /** несовершеннолетним можно в присутствии родителя (пирсинг) */
  minor_with_parent: boolean;
  /** в записи есть шаг «Референс» (описание идеи и фото) */
  needs_reference: boolean;
  master_ids: ID[];
  is_active: boolean;
}
