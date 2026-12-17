import type { Lang } from './i18n';

/** 5000 → «5 000 ₸» */
export function price(n: number): string {
  return `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₸`;
}

/**
 * Время сервера — стенное время Алматы с «+05:00». Берём дату и часы из строки как есть,
 * чтобы телефон в другом часовом поясе показывал то же время, что и салон.
 */
export function parts(iso: string) {
  const [d, t = '00:00'] = iso.split('T');
  const [y, m, day] = d.split('-').map(Number);
  return { y, m, d: day, time: t.slice(0, 5), date: d };
}

const MONTHS: Record<Lang, string[]> = {
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  kk: ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
const WD: Record<Lang, string[]> = {
  ru: ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'],
  kk: ['жс', 'дс', 'сс', 'ср', 'бс', 'жм', 'сб'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

export function weekday(date: string, lang: Lang): string {
  const { y, m, d } = parts(date);
  return WD[lang][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export function dayLabel(date: string, lang: Lang): string {
  const { m, d } = parts(date);
  return lang === 'en' ? `${MONTHS.en[m - 1]} ${d}` : `${d} ${MONTHS[lang][m - 1]}`;
}

/** «чт, 24 декабря, 12:30» */
export function when(iso: string, lang: Lang): string {
  const p = parts(iso);
  return `${weekday(p.date, lang)}, ${dayLabel(p.date, lang)}, ${p.time}`;
}

/** Сегодня в Алматы (UTC+5) — YYYY-MM-DD */
export function todayAlmaty(): string {
  return addDays(new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10), 0);
}

export function addDays(date: string, n: number): string {
  const { y, m, d } = parts(date);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Текст на языке интерфейса из {ru, kk, en} */
export function loc(text: Partial<Record<Lang, string>> | string | null | undefined, lang: Lang): string {
  if (!text) return '';
  if (typeof text === 'string') return text;
  return text[lang] || text.ru || text.en || '';
}
