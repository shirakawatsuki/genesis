import type { KZT } from './common';

/** Правило предоплаты салона или частного мастера. Настраивается в кабинете («Услуги → Предоплата»). */
export interface PrepayPolicy {
  enabled: boolean;
  /** fixed — фиксированная сумма, percent — процент от стоимости услуги */
  mode: 'fixed' | 'percent';
  amount: KZT;
  /** 20–30 */
  percent: number;
}

/**
 * not_required — предоплата не нужна; pending — ожидает оплаты; paid — внесена;
 * refunded — возвращена (отмена > 24 ч); kept — осталась у мастера (поздняя отмена или неявка)
 */
export type PaymentStatus = 'not_required' | 'pending' | 'paid' | 'refunded' | 'kept';
export type PaymentMethod = 'kaspi_qr' | 'card';
