/**
 * Мок-«база данных»: склеивает статические моки из src/data/ и изменения из localStorage.
 * Используется только внутри src/api/. После подключения бэкенда этот файл удаляется.
 */
import { dataAddress, dataName } from '@/lib/translit';
import type { Booking, Category, DaySlots, ISODate, Master, NearestSlot, PrepayPolicy, Salon, Schedule, Service } from '@/types';
import { prepayAmount } from '@/lib/prepay';
import { MASTERS, SALONS_SEED, SERVICES, generateSeedBookings } from '@/data';
import { storage } from '@/lib/storage';
import { addDays, diffDays, nowAlmaty, parseIso } from '@/lib/dates';
import { daySlots, mergeAnySlots, type Interval } from '@/lib/slots';

const K = {
  created: 'bookings_created',
  patch: 'bookings_patch',
  svcPatch: 'services_patch',
  svcCreated: 'services_created',
  sched: 'schedule_patch',
  prepay: 'prepay_policies',
  salonPhotos: 'salon_photos',
  anchor: 'seed_anchor',
} as const;

let version = 0;
const bump = () => {
  version++;
};

// ---------- prepay ----------
/** Правило предоплаты исполнителя (салон или частный мастер): seed + изменения из кабинета */
function prepayPolicy(providerId: string): PrepayPolicy | null {
  const over = storage.get<Record<string, PrepayPolicy>>(K.prepay, {}) ?? {};
  if (over[providerId]) return over[providerId];
  return SALONS_SEED.find((x) => x.id === providerId)?.prepay_policy ?? MASTERS.find((m) => m.id === providerId)?.prepay_policy ?? null;
}

function salonPhotos(salonId: string): string[] {
  return (storage.get<Record<string, string[]>>(K.salonPhotos, {}) ?? {})[salonId] ?? [];
}
function setSalonPhotos(salonId: string, list: string[]): boolean {
  const all = storage.get<Record<string, string[]>>(K.salonPhotos, {}) ?? {};
  all[salonId] = list;
  const ok = storage.set(K.salonPhotos, all);
  bump();
  return ok;
}

function setPrepayPolicy(providerId: string, p: PrepayPolicy) {
  const over = storage.get<Record<string, PrepayPolicy>>(K.prepay, {}) ?? {};
  over[providerId] = p;
  storage.set(K.prepay, over);
  bump();
}

// ---------- services ----------
function services(): Service[] {
  const patch = storage.get<Record<string, Partial<Service>>>(K.svcPatch, {}) ?? {};
  const created = storage.get<Service[]>(K.svcCreated, []) ?? [];
  return [...SERVICES, ...created].map((x) => {
    const svc = patch[x.id] ? { ...x, ...patch[x.id] } : x;
    // предоплата — по правилу исполнителя, если у услуги нет своей суммы
    const total = svc.price_unit === 'hour' ? svc.price * Math.round(svc.duration_min / 60) : svc.price;
    const policy = prepayPolicy(svc.salon_id ?? svc.master_ids[0] ?? '');
    const prepay_amount = svc.prepay_override != null ? Math.min(svc.prepay_override, total) : prepayAmount(policy, total, svc.needs_reference);
    return prepay_amount === svc.prepay_amount ? svc : { ...svc, prepay_amount };
  });
}

// ---------- masters ----------
function masters(): Master[] {
  const sched = storage.get<Record<string, Schedule>>(K.sched, {}) ?? {};
  const svcs = services().filter((s) => s.is_active);
  return MASTERS.map((m) => {
    const p = sched[m.id];
    const base = p ? { ...m, working_days: p.working_days, working_hours: p.working_hours, break_hours: p.break_hours } : m;
    return { ...base, name: dataName(m.name), address: m.address ? dataAddress(m.address) : m.address, prepay_policy: m.salon_id ? null : prepayPolicy(m.id), service_ids: svcs.filter((s) => s.master_ids.includes(m.id)).map((s) => s.id) };
  });
}

// ---------- salons ----------
function salons(): Salon[] {
  const svcs = services().filter((s) => s.is_active);
  return SALONS_SEED.map((s) => {
    const own = svcs.filter((x) => x.salon_id === s.id);
    // фото, загруженные салоном в кабинете, заменяют иллюстрации-обложки
    const up = (storage.get<Record<string, string[]>>(K.salonPhotos, {}) ?? {})[s.id] ?? [];
    const photos = up.length
      ? up.map((url, i) => ({ ...(s.photos[i] ?? s.photos[0]), id: `${s.id}-up-${i}`, url }))
      : s.photos;
    return {
      ...s,
      name: dataName(s.name),
      address: dataAddress(s.address),
      photos,
      prepay_policy: prepayPolicy(s.id) ?? s.prepay_policy,
      min_price: own.length ? Math.min(...own.map((x) => x.price)) : 0,
      masters_count: MASTERS.filter((m) => m.salon_id === s.id).length,
    };
  });
}

// ---------- bookings ----------
/**
 * Seed-записи генерируются относительно «якорной» даты, сохранённой на устройстве,
 * чтобы загрузка дней не менялась каждые сутки. Через 7 дней якорь сдвигается.
 */
let seedCache: { date: string; items: Booking[] } | null = null;
function seedBookings(): Booking[] {
  const now = nowAlmaty();
  let anchor = storage.get<string>(K.anchor);
  if (!anchor || anchor > now.date || diffDays(now.date, anchor) > 7) {
    anchor = now.date;
    storage.set(K.anchor, anchor);
  }
  const key = anchor + '|' + now.date;
  if (!seedCache || seedCache.date !== key) {
    const clock = anchor === now.date ? now : { date: anchor, minutes: 24 * 60 };
    seedCache = { date: key, items: generateSeedBookings(MASTERS, salons(), SERVICES, clock) };
  }
  return seedCache.items;
}

const overlapsBooking = (a: Booking, b: Booking) => a.master_id === b.master_id && a.starts_at < b.ends_at && b.starts_at < a.ends_at;

let bookingsCache: { v: number; items: Booking[] } | null = null;
function bookings(): Booking[] {
  if (bookingsCache && bookingsCache.v === version) return bookingsCache.items;
  const patch = storage.get<Record<string, Partial<Booking>>>(K.patch, {}) ?? {};
  const created = storage.get<Booking[]>(K.created, []) ?? [];
  const createdActive = created.filter((b) => (patch[b.id]?.status ?? b.status) !== 'cancelled').map((b) => ({ ...b, ...patch[b.id] }));
  // seed-запись, пересекающаяся с записью пользователя, считается вытесненной
  const seed = seedBookings().filter((s) => !createdActive.some((c) => overlapsBooking(s, c)));
  const items = [...seed, ...created].map((b) => normalizeBooking(patch[b.id] ? { ...b, ...patch[b.id] } : b));
  bookingsCache = { v: version, items };
  busyCache = null;
  return items;
}

let busyCache: Map<string, Array<Interval & { id: string }>> | null = null;
function busyIndex() {
  bookings();
  if (busyCache) return busyCache;
  const idx = new Map<string, Array<Interval & { id: string }>>();
  for (const b of bookingsCache!.items) {
    if (b.status === 'cancelled') continue;
    const s = parseIso(b.starts_at);
    const e = parseIso(b.ends_at);
    const key = b.master_id + '|' + s.date;
    const arr = idx.get(key) ?? [];
    arr.push({ id: b.id, start: s.minutes, end: e.date === s.date ? e.minutes : 24 * 60 });
    idx.set(key, arr);
  }
  busyCache = idx;
  return idx;
}

function busyFor(masterId: string, date: ISODate, excludeBookingId?: string): Interval[] {
  return (busyIndex().get(masterId + '|' + date) ?? []).filter((x) => x.id !== excludeBookingId);
}

function loadFor(masterId: string, date: ISODate): number {
  return (busyIndex().get(masterId + '|' + date) ?? []).reduce((a, x) => a + (x.end - x.start), 0);
}

// ---------- slots ----------
function computeSlots(service: Service, masterId: string | 'any', date: ISODate, excludeBookingId?: string): DaySlots {
  const ms = masters();
  const sl = salons();
  const ids = masterId === 'any' ? service.master_ids : service.master_ids.includes(masterId) ? [masterId] : [];
  const per = ids
    .map((id) => ms.find((m) => m.id === id))
    .filter((m): m is Master => !!m)
    .map((m) => {
      const salon = m.salon_id ? sl.find((s) => s.id === m.salon_id) ?? null : null;
      const r = daySlots({ master: m, salon, date, duration_min: service.duration_min, busy: busyFor(m.id, date, excludeBookingId) });
      return { ...r, load: loadFor(m.id, date) };
    });
  return {
    date,
    is_working: per.some((p) => p.is_working),
    slots: mergeAnySlots(per),
  };
}

/** Ближайшее окно у набора мастеров (на их самую короткую услугу) в пределах days дней */
function nearestSlot(masterList: Master[], category?: Category, days = 7, from?: ISODate): NearestSlot | null {
  const svcs = services().filter((s) => s.is_active);
  const sl = salons();
  const start = from ?? nowAlmaty().date;
  for (let d = 0; d < days; d++) {
    const date = addDays(start, d);
    let best: NearestSlot | null = null;
    for (const m of masterList) {
      if (category && !m.categories.includes(category)) continue;
      const own = svcs.filter((s) => s.master_ids.includes(m.id) && (!category || s.category === category));
      if (!own.length) continue;
      const dur = Math.min(...own.map((s) => s.duration_min));
      const salon = m.salon_id ? sl.find((s) => s.id === m.salon_id) ?? null : null;
      const r = daySlots({ master: m, salon, date, duration_min: dur, busy: busyFor(m.id, date) });
      const first = r.slots[0];
      if (first && (!best || first.starts_at < best.starts_at)) best = { master_id: m.id, starts_at: first.starts_at };
    }
    if (best) return best;
  }
  return null;
}

/** Записи, сохранённые до появления статусов предоплаты, дополняются значениями по умолчанию */
function normalizeBooking(b: Booking): Booking {
  if (b.payment_status && b.reschedule_count !== undefined) return b;
  return {
    ...b,
    prepay_amount: b.prepay_amount ?? b.prepaid_amount ?? 0,
    payment_status: b.payment_status ?? (b.prepaid ? 'paid' : 'not_required'),
    payment_method: b.payment_method ?? (b.prepaid ? 'kaspi_qr' : null),
    reschedule_count: b.reschedule_count ?? 0,
  };
}

// ---------- writes ----------
function addBooking(b: Booking) {
  const created = storage.get<Booking[]>(K.created, []) ?? [];
  created.push(b);
  if (!storage.set(K.created, created)) throw new Error('Не удалось сохранить запись на устройстве');
  bump();
}

/** id записей, созданных на этом устройстве */
function createdBookingIds(): Set<string> {
  return new Set((storage.get<Booking[]>(K.created, []) ?? []).map((b) => b.id));
}

/** Удалить записи, созданные на этом устройстве (удаление данных клиента) */
function removeCreatedBookings(phones: Set<string>): Booking[] {
  const created = storage.get<Booking[]>(K.created, []) ?? [];
  const removed = created.filter((b) => phones.has(b.phone));
  storage.set(K.created, created.filter((b) => !phones.has(b.phone)));
  const patch = storage.get<Record<string, Partial<Booking>>>(K.patch, {}) ?? {};
  removed.forEach((b) => delete patch[b.id]);
  storage.set(K.patch, patch);
  bump();
  return removed;
}

function patchBooking(id: string, p: Partial<Booking>) {
  const patch = storage.get<Record<string, Partial<Booking>>>(K.patch, {}) ?? {};
  patch[id] = { ...(patch[id] ?? {}), ...p };
  storage.set(K.patch, patch);
  bump();
}

function patchService(id: string, p: Partial<Service>) {
  const isCreated = (storage.get<Service[]>(K.svcCreated, []) ?? []).some((s) => s.id === id);
  if (isCreated) {
    const created = (storage.get<Service[]>(K.svcCreated, []) ?? []).map((s) => (s.id === id ? { ...s, ...p } : s));
    storage.set(K.svcCreated, created);
  } else {
    const patch = storage.get<Record<string, Partial<Service>>>(K.svcPatch, {}) ?? {};
    patch[id] = { ...(patch[id] ?? {}), ...p };
    storage.set(K.svcPatch, patch);
  }
  bump();
}

function addService(s: Service) {
  const created = storage.get<Service[]>(K.svcCreated, []) ?? [];
  created.push(s);
  storage.set(K.svcCreated, created);
  bump();
}

function setSchedule(s: Schedule) {
  const sched = storage.get<Record<string, Schedule>>(K.sched, {}) ?? {};
  sched[s.master_id] = s;
  storage.set(K.sched, sched);
  bump();
}

function resetDemo() {
  storage.clearAll();
  bump();
}

export const db = {
  services,
  masters,
  salons,
  bookings,
  busyFor,
  computeSlots,
  nearestSlot,
  addBooking,
  removeCreatedBookings,
  createdBookingIds,
  patchBooking,
  patchService,
  addService,
  setSchedule,
  prepayPolicy,
  setPrepayPolicy,
  salonPhotos,
  setSalonPhotos,
  resetDemo,
};
