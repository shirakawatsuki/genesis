import type { City, District, Master, Salon, Service } from '@/types';
import { serviceTemplateCode } from '@/data/services';
import { addDays, isoToMs, parseIso, todayKey } from '@/lib/dates';
import { servicePriceTotal } from './bookings';
import { db } from './db';
import { delay } from './client';

/** Вариант записи: реальное свободное окно реального мастера на реальную услугу */
export interface AgentOption {
  master: Master;
  salon: Salon | null;
  service: Service;
  starts_at: string;
  price: number;
  prepay: number;
  district: District | null;
}

export interface OptionQuery {
  city: City;
  /** коды шаблонов услуг по приоритету (nails_design, nails_gel …) */
  codes: string[];
  date?: string;
  /** сколько дней смотреть начиная с date */
  days?: number;
  fromMin?: number;
  toMin?: number;
  district?: District;
  priceMax?: number;
  /** теги специализации, которым мастер должен соответствовать (french) */
  tags?: string[];
  limit?: number;
}

function findOptions(q: OptionQuery): AgentOption[] {
  const now = Date.now();
  const salons = db.salons();
  const masters = db.masters();
  const today = todayKey();
  const start = q.date && q.date >= today ? q.date : today;
  const days = q.days ?? 1;
  const out: AgentOption[] = [];
  for (const code of q.codes) {
    const services = db.services().filter((s) => s.is_active && serviceTemplateCode(s.id) === code);
    for (const svc of services) {
      const total = servicePriceTotal(svc);
      if (q.priceMax && total > q.priceMax) continue;
      for (const mid of svc.master_ids) {
        const m = masters.find((x) => x.id === mid);
        if (!m || m.city !== q.city) continue;
        const salon = m.salon_id ? salons.find((s) => s.id === m.salon_id) ?? null : null;
        const district = m.district ?? salon?.district ?? null;
        if (q.district && district !== q.district) continue;
        if (q.tags?.length && !q.tags.every((t) => m.spec_tags.includes(t))) continue;
        let found: string | null = null;
        for (let d = 0; d < days && !found; d++) {
          const date = addDays(start, d);
          const day = db.computeSlots(svc, m.id, date);
          const slot = day.slots.find((s) => {
            const min = parseIso(s.starts_at).minutes;
            return isoToMs(s.starts_at) > now + 30 * 60_000 && (q.fromMin === undefined || min >= q.fromMin) && (q.toMin === undefined || min + svc.duration_min <= q.toMin);
          });
          if (slot) found = slot.starts_at;
        }
        if (found) out.push({ master: m, salon, service: svc, starts_at: found, price: total, prepay: svc.prepay_amount, district });
      }
    }
    if (out.length >= (q.limit ?? 3)) break;
  }
  // раньше и выше рейтинг; по возможности — разные салоны
  out.sort((a, b) => a.starts_at.localeCompare(b.starts_at) || b.master.rating - a.master.rating);
  const seen = new Set<string>();
  const uniq = out.filter((o) => {
    const k = o.salon?.id ?? o.master.id;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return [...uniq, ...out.filter((o) => !uniq.includes(o))].slice(0, q.limit ?? 3);
}

export const agent = {
  /** GET /agent/options — варианты записи под запрос (для ИИ-консьержа). Только существующие окна. */
  async options(q: OptionQuery): Promise<AgentOption[]> {
    return delay(findOptions(q), 150);
  },

  /** Ближайшие свободные окна мастера на услугу (перенос записи) */
  async masterSlots(masterId: string, serviceId: string, excludeBookingId?: string, n = 3): Promise<string[]> {
    const svc = db.services().find((s) => s.id === serviceId);
    if (!svc) return delay([]);
    const out: string[] = [];
    for (let d = 0; d < 7 && out.length < n; d++) {
      const day = db.computeSlots(svc, masterId, addDays(todayKey(), d), excludeBookingId);
      for (const s of day.slots) {
        if (isoToMs(s.starts_at) < Date.now() + 60 * 60_000) continue;
        // окна через час-полтора, чтобы варианты отличались
        if (out.length && isoToMs(s.starts_at) - isoToMs(out[out.length - 1]) < 90 * 60_000) continue;
        out.push(s.starts_at);
        if (out.length >= n) break;
      }
    }
    return delay(out, 150);
  },

  /** Пустые окна мастеров салона на день: первое свободное время по каждому мастеру */
  async freeWindows(salonId: string, date: string): Promise<Array<{ master: Master; service: Service; starts_at: string[] }>> {
    const masters = db.masters().filter((m) => m.salon_id === salonId);
    const services = db.services().filter((s) => s.is_active && s.salon_id === salonId);
    const out: Array<{ master: Master; service: Service; starts_at: string[] }> = [];
    for (const m of masters) {
      const svc = services.filter((s) => s.master_ids.includes(m.id)).sort((a, b) => b.price - a.price)[0];
      if (!svc) continue;
      const slots = db.computeSlots(svc, m.id, date).slots.filter((s) => isoToMs(s.starts_at) > Date.now());
      // показываем начала свободных промежутков, а не каждые 15 минут
      const starts: string[] = [];
      for (const s of slots) if (!starts.length || isoToMs(s.starts_at) - isoToMs(starts[starts.length - 1]) >= 120 * 60_000) starts.push(s.starts_at);
      if (starts.length) out.push({ master: m, service: svc, starts_at: starts.slice(0, 3) });
    }
    return delay(out, 150);
  },
};
