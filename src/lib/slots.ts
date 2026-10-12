/**
 * Генерация свободных окон.
 * Окно доступно, если:
 *  1) день — рабочий у мастера и салон в этот день открыт;
 *  2) услуга целиком помещается в рабочие часы (пересечение часов мастера и салона);
 *  3) не пересекается с перерывом и с существующими записями (кроме отменённых);
 *  4) для сегодняшнего дня — начинается не раньше, чем через MIN_LEAD_MIN минут от текущего времени.
 */
import type { ISODate, Master, Salon, Slot, TimeRange } from '@/types';
import { hhmmToMin, nowAlmaty, toIso, weekdayOf, type WallClock } from './dates';

export const SLOT_STEP_MIN = 30;
export const MIN_LEAD_MIN = 30;

export interface Interval {
  start: number;
  end: number;
}

/** Рабочее окно мастера в конкретный день (минуты от полуночи) или null — выходной */
export function workingWindow(master: Pick<Master, 'working_days' | 'working_hours'>, salon: Pick<Salon, 'working_hours'> | null, date: ISODate): Interval | null {
  const wd = weekdayOf(date);
  if (!master.working_days.includes(wd)) return null;
  let start = hhmmToMin(master.working_hours.start);
  let end = hhmmToMin(master.working_hours.end);
  if (salon) {
    const sh = salon.working_hours[String(wd) as keyof Salon['working_hours']];
    if (!sh) return null;
    start = Math.max(start, hhmmToMin(sh.start));
    end = Math.min(end, hhmmToMin(sh.end));
  }
  return end > start ? { start, end } : null;
}

export function rangeToInterval(r: TimeRange | null): Interval | null {
  return r ? { start: hhmmToMin(r.start), end: hhmmToMin(r.end) } : null;
}

const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

export interface DaySlotsInput {
  master: Pick<Master, 'id' | 'working_days' | 'working_hours' | 'break_hours'>;
  salon: Pick<Salon, 'working_hours'> | null;
  date: ISODate;
  duration_min: number;
  /** занятые интервалы мастера в этот день */
  busy: Interval[];
  now?: WallClock;
}

export function daySlots({ master, salon, date, duration_min, busy, now = nowAlmaty() }: DaySlotsInput): { is_working: boolean; slots: Slot[] } {
  const win = workingWindow(master, salon, date);
  if (!win) return { is_working: false, slots: [] };
  if (date < now.date) return { is_working: true, slots: [] };

  const blocked = [...busy];
  const br = rangeToInterval(master.break_hours);
  if (br) blocked.push(br);

  const earliest = date === now.date ? now.minutes + MIN_LEAD_MIN : 0;
  const slots: Slot[] = [];
  for (let t = win.start; t + duration_min <= win.end; t += SLOT_STEP_MIN) {
    if (t < earliest) continue;
    const iv = { start: t, end: t + duration_min };
    if (blocked.some((b) => overlaps(iv, b))) continue;
    slots.push({ master_id: master.id, starts_at: toIso(date, t), ends_at: toIso(date, t + duration_min) });
  }
  return { is_working: true, slots };
}

/** Слияние окон нескольких мастеров для режима «любой свободный»: на каждое время — наименее загруженный мастер */
export function mergeAnySlots(perMaster: Array<{ slots: Slot[]; load: number }>): Slot[] {
  const byTime = new Map<string, { slot: Slot; load: number }>();
  for (const { slots, load } of perMaster) {
    for (const s of slots) {
      const cur = byTime.get(s.starts_at);
      if (!cur || load < cur.load) byTime.set(s.starts_at, { slot: s, load });
    }
  }
  return [...byTime.values()].map((v) => v.slot).sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1));
}
