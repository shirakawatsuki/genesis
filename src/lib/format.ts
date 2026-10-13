import type { TKey } from '@/i18n';
import { todayKey, addDays, parseIso, minToHHMM } from './dates';
import { currentLang, currentLocale } from './locale';
import { kk as kkDict } from '@/i18n/kk';
import { weekdayOf, dayOfMonth, monthOf } from './dates';
import type { ISODate, ISODateTime } from '@/types';

/**
 * Форматирование через Intl по текущему языку (ru-RU / kk-KZ / en-US).
 * Даты внутри — «настенные» даты Алматы, поэтому в Intl передаём UTC-полночь и timeZone: 'UTC'.
 */
type T = (k: TKey, v?: Record<string, string | number>) => string;

const nfCache = new Map<string, Intl.NumberFormat>();
const dfCache = new Map<string, Intl.DateTimeFormat>();
function nf(locale: string) {
  let f = nfCache.get(locale);
  if (!f) nfCache.set(locale, (f = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })));
  return f;
}
function df(locale: string, opts: Intl.DateTimeFormatOptions) {
  const k = locale + JSON.stringify(opts);
  let f = dfCache.get(k);
  if (!f) dfCache.set(k, (f = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...opts })));
  return f;
}
/**
 * Не во всех браузерах есть данные ICU для казахского (часть сборок Chromium отдаёт английский).
 * Тогда числа форматируем по ru-RU (та же группировка пробелами), а даты собираем из словаря kk.
 */
const KK_INTL = (() => {
  try {
    return Intl.DateTimeFormat.supportedLocalesOf(['kk-KZ']).length > 0;
  } catch {
    return false;
  }
})();
const numberLocale = () => (currentLang() === 'kk' && !KK_INTL ? 'ru-RU' : currentLocale());
const kkManualDates = () => currentLang() === 'kk' && !KK_INTL;
const kkMonth = (key: ISODate) => kkDict[`month.gen.${monthOf(key)}` as keyof typeof kkDict];
const kkWeekday = (key: ISODate) => kkDict[`weekday.short.${weekdayOf(key)}` as keyof typeof kkDict];

const keyToDate = (key: ISODate) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** 15 000 ₸ (ru, kk) / 15,000 ₸ (en) */
export function formatPrice(n: number): string {
  return `${nf(numberLocale()).format(n)} ₸`;
}

export function formatNumber(n: number): string {
  return nf(numberLocale()).format(n);
}

export function formatDuration(min: number, t: T): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} ${t('common.min')}`;
  if (!m) return `${h} ${t('common.hour')}`;
  return `${h} ${t('common.hour')} ${m} ${t('common.min')}`;
}

/** «12 октября» / «12 қазан» / «October 12» */
export function formatDate(key: ISODate, _t?: T): string {
  if (kkManualDates()) return `${dayOfMonth(key)} ${kkMonth(key)}`;
  return df(currentLocale(), { day: 'numeric', month: 'long' }).format(keyToDate(key));
}

/** Название месяца в родительном падеже/форме для «12 октября» — без числа */
export function formatMonth(key: ISODate): string {
  if (kkManualDates()) return kkMonth(key);
  const parts = df(currentLocale(), { day: 'numeric', month: 'long' }).formatToParts(keyToDate(key));
  return parts.find((p) => p.type === 'month')?.value ?? '';
}

/** «пн» / «дс» / «Mon» */
export function weekdayShort(key: ISODate, _t?: T): string {
  if (kkManualDates()) return kkWeekday(key);
  return df(currentLocale(), { weekday: 'short' }).format(keyToDate(key)).replace('.', '');
}

/** «Сегодня» / «Завтра» / «пт, 16 октября» / «Fri, October 16» */
export function formatDayLabel(key: ISODate, t: T): string {
  const today = todayKey();
  if (key === today) return t('common.today');
  if (key === addDays(today, 1)) return t('common.tomorrow');
  if (kkManualDates()) return `${kkWeekday(key)}, ${dayOfMonth(key)} ${kkMonth(key)}`;
  return df(currentLocale(), { weekday: 'short', day: 'numeric', month: 'long' }).format(keyToDate(key));
}

export function formatTime(iso: ISODateTime): string {
  return minToHHMM(parseIso(iso).minutes);
}

/** «Сегодня, 14:30» */
export function formatSlot(iso: ISODateTime, t: T): string {
  const { date, minutes } = parseIso(iso);
  return `${formatDayLabel(date, t)}, ${minToHHMM(minutes)}`;
}

export function priceLevelSymbol(level: number): string {
  return '₸'.repeat(level);
}

/** То же, но для середины фразы: «перенесена на завтра, 12:30» (в английском — без изменений) */
export function formatSlotInline(iso: ISODateTime, t: T): string {
  const s = formatSlot(iso, t);
  return currentLocale().startsWith('en') ? s : s.charAt(0).toLowerCase() + s.slice(1);
}

/** Цена услуги с учётом единицы: «25 000 ₸» или «22 000 ₸ / час» */
export function formatServicePrice(svc: { price: number; price_unit: 'service' | 'hour' }, t: T, from = false): string {
  if (svc.price_unit === 'hour') return t(from ? 'price.fromPerHour' : 'price.perHour', { price: formatPrice(svc.price) });
  return formatPrice(svc.price);
}
