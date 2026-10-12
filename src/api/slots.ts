import type { DaySlots, NearestSlot } from '@/types';
import { db } from './db';
import { delay, fail } from './client';
import { addDays, todayKey } from '@/lib/dates';

export const slots = {
  /**
   * GET /slots?service_id=&master_id=any|{id}&date=YYYY-MM-DD
   * Свободные окна на день. master_id = "any" — объединение окон всех мастеров услуги.
   */
  async list(params: { service_id: string; master_id: string | 'any'; date: string; exclude_booking_id?: string }): Promise<DaySlots> {
    const svc = db.services().find((s) => s.id === params.service_id);
    if (!svc) return fail(404, 'Услуга не найдена');
    if (params.master_id !== 'any' && !svc.master_ids.includes(params.master_id)) return fail(422, 'Этот мастер не выполняет выбранную услугу');
    return delay(db.computeSlots(svc, params.master_id, params.date, params.exclude_booking_id), 180);
  },

  /** GET /slots/days?service_id=&master_id=&from=&days= — сколько окон в каждый из дней (для ленты дат) */
  async days(params: { service_id: string; master_id: string | 'any'; from?: string; days?: number; exclude_booking_id?: string }): Promise<Array<{ date: string; is_working: boolean; count: number }>> {
    const svc = db.services().find((s) => s.id === params.service_id);
    if (!svc) return fail(404, 'Услуга не найдена');
    const from = params.from ?? todayKey();
    const out = Array.from({ length: params.days ?? 14 }, (_, i) => {
      const date = addDays(from, i);
      const r = db.computeSlots(svc, params.master_id, date, params.exclude_booking_id);
      return { date, is_working: r.is_working, count: r.slots.length };
    });
    return delay(out, 160);
  },

  /** GET /slots/nearest?master_id= | salon_id= */
  async nearest(params: { master_id?: string; salon_id?: string; category?: string }): Promise<NearestSlot | null> {
    const ms = db.masters().filter((m) => (params.master_id ? m.id === params.master_id : m.salon_id === params.salon_id));
    return delay(db.nearestSlot(ms, params.category as never), 150);
  },
};
