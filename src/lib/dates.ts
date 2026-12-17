/**
 * Работа с датами по времени Алматы (UTC+5, без перехода на летнее время).
 * Никакого toISOString(): он отдаёт UTC и в Алматы после 19:00 сдвигает дату на следующий день.
 * Внутри приложения дата — строка "YYYY-MM-DD", время — минуты от полуночи,
 * момент — ISO-строка с явным смещением "+05:00".
 */
import type { ISODate, ISODateTime } from '@/types';

export const TZ_OFFSET_MIN = 5 * 60;
export const TZ_SUFFIX = '+05:00';

const pad = (n: number) => String(n).padStart(2, '0');

export interface WallClock {
  date: ISODate;
  minutes: number;
}

/** Текущие дата и время в Алматы — независимо от часового пояса устройства */
export function nowAlmaty(now: number = Date.now()): WallClock {
  const d = new Date(now + TZ_OFFSET_MIN * 60_000);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}

export function todayKey(): ISODate {
  return nowAlmaty().date;
}

function keyToUtc(key: ISODate): number {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(key: ISODate, n: number): ISODate {
  const d = new Date(keyToUtc(key) + n * 86_400_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((keyToUtc(a) - keyToUtc(b)) / 86_400_000);
}

/** 1 = понедельник … 7 = воскресенье */
export function weekdayOf(key: ISODate): number {
  const wd = new Date(keyToUtc(key)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export function dayOfMonth(key: ISODate): number {
  return Number(key.slice(8, 10));
}

export function monthOf(key: ISODate): number {
  return Number(key.slice(5, 7));
}

/** Понедельник недели, в которую входит дата */
export function startOfWeek(key: ISODate): ISODate {
  return addDays(key, 1 - weekdayOf(key));
}

export function hhmmToMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function minToHHMM(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

/** "2026-10-12" + 870 → "2026-10-12T14:30:00+05:00" */
export function toIso(date: ISODate, minutes: number): ISODateTime {
  return `${date}T${minToHHMM(minutes)}:00${TZ_SUFFIX}`;
}

/** Разбор ISO-строки в настенное время Алматы. Строки с другим смещением тоже корректно переводятся. */
export function parseIso(iso: ISODateTime): WallClock {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/.exec(iso);
  if (m && m[4] === TZ_SUFFIX) {
    return { date: m[1], minutes: Number(m[2]) * 60 + Number(m[3]) };
  }
  return nowAlmaty(new Date(iso).getTime());
}

export function isoToMs(iso: ISODateTime): number {
  return new Date(iso).getTime();
}

export function nowIso(): ISODateTime {
  const n = nowAlmaty();
  return toIso(n.date, n.minutes);
}

export function nextDays(count: number, from: ISODate = todayKey()): ISODate[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

/** Время с сервера без смещения — это время Алматы: приклеиваем смещение, чтобы браузер в другом поясе не сдвигал часы */
export function toIsoLocal(value: string): ISODateTime {
  return /(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value.replace(/\.\d+$/, '')}${TZ_SUFFIX}`;
}
