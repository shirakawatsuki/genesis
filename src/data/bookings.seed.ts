import type { Booking, BookingSource, BookingStatus, Master, PaymentStatus, Salon, Service } from '@/types';
import { CLIENT_POOL, DEMO_CLIENT } from './clients';
import { seeded, pick, hashString } from '@/lib/rand';
import { addDays, nowAlmaty, toIso, type WallClock } from '@/lib/dates';
import { workingWindow, rangeToInterval, SLOT_STEP_MIN, type Interval } from '@/lib/slots';

/**
 * Seed-записи: генерируются детерминированно относительно сегодняшней даты,
 * чтобы у каждого дня была своя загрузка, а кабинет мастера и статистика не были пустыми.
 * Диапазон: 75 дней назад … 14 дней вперёд.
 */
const PAST_DAYS = 75;
const FUTURE_DAYS = 14;

function loadFactor(offset: number): number {
  if (offset < 0) return 0.55;
  if (offset === 0) return 0.5;
  if (offset <= 3) return 0.42;
  if (offset <= 7) return 0.3;
  return 0.16;
}

const SOURCES: BookingSource[] = ['genesis', 'genesis', 'genesis', 'whatsapp', 'instagram', 'phone', 'walk_in'];

interface FixedBooking {
  master_key_index: number;
  service_index: number;
  offset: number;
  minutes: number;
  status: BookingStatus;
  /** для демонстрации статусов предоплаты в «Моих записях» */
  payment?: PaymentStatus;
}

export function generateSeedBookings(masters: Master[], salons: Salon[], services: Service[], now: WallClock = nowAlmaty()): Booking[] {
  const today = now.date;
  const salonById = new Map(salons.map((s) => [s.id, s]));
  const servicesByMaster = new Map<string, Service[]>();
  for (const s of services) for (const mid of s.master_ids) servicesByMaster.set(mid, [...(servicesByMaster.get(mid) ?? []), s]);

  const out: Booking[] = [];
  let n = 0;

  // демо-клиент: пара прошедших визитов и одна предстоящая запись
  const demo: FixedBooking[] = [
    { master_key_index: 0, service_index: 0, offset: -24, minutes: 11 * 60, status: 'completed' },
    { master_key_index: 5, service_index: 0, offset: -10, minutes: 15 * 60, status: 'completed' },
    { master_key_index: 6, service_index: 1, offset: 2, minutes: 12 * 60, status: 'confirmed' },
    // предоплата: одна ждёт оплаты, одна отменена заранее — предоплата возвращена
    { master_key_index: 0, service_index: 1, offset: 4, minutes: 14 * 60, status: 'confirmed', payment: 'pending' },
    { master_key_index: 0, service_index: 0, offset: -3, minutes: 16 * 60, status: 'cancelled', payment: 'refunded' },
  ];
  const fixedBusy = new Map<string, Interval[]>();
  for (const f of demo) {
    const m = masters[f.master_key_index];
    const salon = m.salon_id ? salonById.get(m.salon_id) ?? null : null;
    const svc = (servicesByMaster.get(m.id) ?? [])[f.service_index];
    if (!svc) continue;
    let off = f.offset;
    while (!workingWindow(m, salon, addDays(today, off))) off += f.offset < 0 ? -1 : 1;
    const date = addDays(today, off);
    const win = workingWindow(m, salon, date)!;
    const start = Math.min(Math.max(f.minutes, win.start), win.end - svc.duration_min);
    const key = m.id + date;
    fixedBusy.set(key, [...(fixedBusy.get(key) ?? []), { start, end: start + svc.duration_min }]);
    out.push(makeBooking(++n, m, svc, date, start, DEMO_CLIENT, f.status, 'genesis', date, now, undefined, f.payment));
  }

  for (const m of masters) {
    const salon = m.salon_id ? salonById.get(m.salon_id) ?? null : null;
    const svcs = servicesByMaster.get(m.id) ?? [];
    if (!svcs.length) continue;
    const br = rangeToInterval(m.break_hours);
    for (let off = -PAST_DAYS; off <= FUTURE_DAYS; off++) {
      const date = addDays(today, off);
      const win = workingWindow(m, salon, date);
      if (!win) continue;
      const rnd = seeded(`bk-${m.id}-${date}`);
      const busy: Interval[] = [...(fixedBusy.get(m.id + date) ?? [])];
      if (br) busy.push(br);
      const p = loadFactor(off) * (0.6 + rnd() * 0.8);
      let t = win.start;
      while (t < win.end) {
        const svc = pick(rnd, svcs);
        const iv = { start: t, end: t + svc.duration_min };
        const free = iv.end <= win.end && !busy.some((b) => iv.start < b.end && b.start < iv.end);
        if (free && rnd() < p) {
          busy.push(iv);
          const pool = off > -45 ? CLIENT_POOL.slice(0, 30) : CLIENT_POOL;
          const client = pick(rnd, pool);
          const isPast = date < today || (date === today && iv.end <= now.minutes);
          let status: BookingStatus;
          const r = rnd();
          // сегодняшние прошедшие визиты чаще ждут отметки мастера «пришёл / не пришёл»
          if (isPast && date === today) status = r < 0.05 ? 'cancelled' : r < 0.75 ? 'confirmed' : 'completed';
          else if (isPast) status = r < 0.07 ? 'no_show' : r < 0.13 ? 'cancelled' : 'completed';
          else status = r < 0.05 ? 'cancelled' : 'confirmed';
          const createdOffset = off - 1 - Math.floor(rnd() * 6);
          out.push(makeBooking(++n, m, svc, date, t, client, status, pick(rnd, SOURCES), addDays(today, Math.min(createdOffset, 0)), now, rnd));
          t = iv.end + (rnd() < 0.5 ? 0 : SLOT_STEP_MIN);
          t = Math.ceil(t / SLOT_STEP_MIN) * SLOT_STEP_MIN;
        } else {
          t += SLOT_STEP_MIN;
        }
      }
    }
  }
  return out;
}

/** Стабильный id: зависит только от мастера, даты и времени — изменения из localStorage не «переезжают» на другие записи */
function seedId(masterId: string, date: string, start: number): string {
  const h = hashString(masterId).toString(16).padStart(8, '0').slice(0, 8);
  return `${h}-0000-4000-8000-${date.replace(/-/g, '')}${String(start).padStart(4, '0')}`;
}

function makeBooking(
  _n: number,
  m: Master,
  svc: Service,
  date: string,
  start: number,
  client: { name: string; phone: string },
  status: BookingStatus,
  source: BookingSource,
  createdDate: string,
  _now: WallClock,
  rnd: () => number = () => 0.5,
  forcePayment?: PaymentStatus,
): Booking {
  const need = svc.prepay_amount;
  const prepaid = forcePayment ? forcePayment !== 'pending' && forcePayment !== 'not_required' : need > 0 && rnd() < 0.92;
  // статус предоплаты по правилам: отмена — возврат, неявка — остаётся у мастера; без оплаты будущая запись ждёт оплаты
  const payment: PaymentStatus =
    forcePayment ?? (!need ? 'not_required' : prepaid ? (status === 'cancelled' ? 'refunded' : status === 'no_show' ? 'kept' : 'paid') : status === 'confirmed' && date >= _now.date ? 'pending' : 'not_required');
  return {
    id: seedId(m.id, date, start),
    service_id: svc.id,
    master_id: m.id,
    salon_id: m.salon_id,
    starts_at: toIso(date, start),
    ends_at: toIso(date, start + svc.duration_min),
    client_name: client.name,
    phone: client.phone,
    comment: '',
    status,
    reference_text: '',
    reference_photos: [],
    age_confirmed: svc.min_age !== null,
    prepaid,
    prepaid_amount: prepaid ? need : 0,
    prepay_amount: need,
    payment_status: payment,
    payment_method: prepaid ? 'kaspi_qr' : null,
    reschedule_count: 0,
    price: svc.price,
    source,
    created_at: toIso(createdDate, 9 * 60 + Math.floor(rnd() * 600)),
  };
}
