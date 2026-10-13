import type { TKey } from '@/i18n';
import { dayOfMonth, monthOf, todayKey, addDays, weekdayOf, parseIso, minToHHMM } from './dates';
import type { ISODate, ISODateTime } from '@/types';

type T = (k: TKey, v?: Record<string, string | number>) => string;

export function formatPrice(n: number): string {
  return n.toLocaleString('ru-RU').replace(/,/g, ' ') + ' ₸';
}

export function formatDuration(min: number, t: T): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} ${t('common.min')}`;
  if (!m) return `${h} ${t('common.hour')}`;
  return `${h} ${t('common.hour')} ${m} ${t('common.min')}`;
}

/** "12 октября" / "12 қазан" */
export function formatDate(key: ISODate, t: T): string {
  return `${dayOfMonth(key)} ${t(`month.gen.${monthOf(key)}` as TKey)}`;
}

export function weekdayShort(key: ISODate, t: T): string {
  return t(`weekday.short.${weekdayOf(key)}` as TKey);
}

/** "Сегодня" / "Завтра" / "пт, 16 октября" */
export function formatDayLabel(key: ISODate, t: T): string {
  const today = todayKey();
  if (key === today) return t('common.today');
  if (key === addDays(today, 1)) return t('common.tomorrow');
  return `${weekdayShort(key, t)}, ${formatDate(key, t)}`;
}

export function formatTime(iso: ISODateTime): string {
  return minToHHMM(parseIso(iso).minutes);
}

/** "Сегодня в 14:30" */
export function formatSlot(iso: ISODateTime, t: T): string {
  const { date, minutes } = parseIso(iso);
  return `${formatDayLabel(date, t)}, ${minToHHMM(minutes)}`;
}

export function priceLevelSymbol(level: number): string {
  return '₸'.repeat(level);
}

/** То же, но для середины фразы: «перенесена на завтра, 12:30» */
export function formatSlotInline(iso: ISODateTime, t: T): string {
  const s = formatSlot(iso, t);
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/** Цена услуги с учётом единицы: «25 000 ₸» или «22 000 ₸ / час» */
export function formatServicePrice(svc: { price: number; price_unit: 'service' | 'hour' }, t: T, from = false): string {
  if (svc.price_unit === 'hour') return t(from ? 'price.fromPerHour' : 'price.perHour', { price: formatPrice(svc.price) });
  return formatPrice(svc.price);
}
