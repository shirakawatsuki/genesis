import type { Booking, BookingCreate, BookingExpanded, BookingStatus, Paginated, PaymentMethod } from '@/types';
import { DEMO_CLIENT } from '@/data';
import { db } from './db';
import { delay, fail } from './client';
import { dataName } from '@/lib/translit';
import { isoToMs, nowIso, parseIso } from '@/lib/dates';
import { normalizePhone, validateKzPhone } from '@/lib/phone';
import { storage } from '@/lib/storage';

const MY_PHONES = 'my_phones';
/** Отмена больше чем за 24 часа — предоплата возвращается; позже или неявка — остаётся у мастера */
export const FREE_CANCEL_HOURS = 24;
/** Бесплатных переносов на одну запись */
export const FREE_RESCHEDULES = 1;

function myPhones(): string[] {
  return Array.from(new Set([DEMO_CLIENT.phone, ...(storage.get<string[]>(MY_PHONES, []) ?? [])]));
}

function expand(b: Booking): BookingExpanded {
  const service = db.services().find((s) => s.id === b.service_id)!;
  const master = db.masters().find((m) => m.id === b.master_id)!;
  const salon = b.salon_id ? db.salons().find((s) => s.id === b.salon_id) ?? null : null;
  return { ...b, service, master, salon };
}

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
  }
}

/** Итоговая цена записи: для услуг «за час» — цена × часы */
export function servicePriceTotal(svc: { price: number; price_unit: 'service' | 'hour'; duration_min: number }): number {
  return svc.price_unit === 'hour' ? svc.price * Math.round(svc.duration_min / 60) : svc.price;
}

export const bookings = {
  /** POST /bookings */
  async create(body: BookingCreate): Promise<BookingExpanded> {
    const svc = db.services().find((s) => s.id === body.service_id && s.is_active);
    if (!svc) return fail(404, 'Услуга не найдена или больше не оказывается');
    if (body.master_id !== 'any' && !svc.master_ids.includes(body.master_id)) return fail(422, 'Этот мастер не выполняет выбранную услугу');
    if (body.client_name.trim().length < 2) return fail(422, 'Укажите имя — минимум 2 буквы');
    if (validateKzPhone(body.phone)) return fail(422, 'Укажите телефон в формате +7 7XX XXX XX XX');
    if (isoToMs(body.starts_at) < Date.now()) return fail(422, 'Нельзя записаться на прошедшее время');
    if (svc.min_age && !body.age_confirmed) return fail(422, 'Подтвердите, что вам есть 18 лет');
    if (svc.needs_reference && svc.prepay_amount > 0 && !body.prepay) return fail(422, 'Для этой услуги нужна предоплата');
    if ((body.reference_photos?.length ?? 0) > 3) return fail(422, 'Можно прикрепить до 3 фото');

    const { date } = parseIso(body.starts_at);
    const day = db.computeSlots(svc, body.master_id, date);
    const slot = day.slots.find((s) => s.starts_at === body.starts_at);
    if (!slot) return fail(409, 'Это время только что заняли. Выберите другое окно.');

    const phone = normalizePhone(body.phone);
    const need = svc.prepay_amount;
    const prepaid = body.prepay && need > 0;
    const booking: Booking = {
      id: newId(),
      service_id: svc.id,
      master_id: slot.master_id,
      salon_id: svc.salon_id,
      starts_at: slot.starts_at,
      ends_at: slot.ends_at,
      client_name: body.client_name.trim(),
      phone,
      comment: body.comment?.trim() ?? '',
      status: 'confirmed',
      reference_text: body.reference_text?.trim() ?? '',
      reference_photos: body.reference_photos ?? [],
      age_confirmed: !!body.age_confirmed,
      prepaid,
      prepaid_amount: prepaid ? need : 0,
      prepay_amount: need,
      // «оплачу позже» — запись создаётся, предоплата ждёт оплаты
      payment_status: !need ? 'not_required' : prepaid ? 'paid' : 'pending',
      payment_method: prepaid ? body.payment_method ?? 'kaspi_qr' : null,
      reschedule_count: 0,
      price: servicePriceTotal(svc),
      source: 'genesis',
      created_at: nowIso(),
    };
    try {
      db.addBooking(booking);
    } catch (e) {
      return fail(507, 'Не удалось сохранить запись на устройстве');
    }
    storage.set(MY_PHONES, Array.from(new Set([...(storage.get<string[]>(MY_PHONES, []) ?? []), phone])));
    storage.set('client_profile', { name: booking.client_name, phone });
    return delay(expand(booking), 500);
  },

  /** GET /bookings/{id} */
  async get(id: string): Promise<BookingExpanded> {
    const b = db.bookings().find((x) => x.id === id);
    return b ? delay(expand(b)) : fail(404, 'Запись не найдена');
  },

  /** GET /bookings?phone=…&expand=true — записи клиента (в демо — все телефоны, с которых записывались на этом устройстве) */
  async listMine(): Promise<Paginated<BookingExpanded>> {
    const phones = new Set(myPhones());
    const items = db
      .bookings()
      .filter((b) => phones.has(b.phone))
      .map(expand)
      .sort((a, b) => (a.starts_at < b.starts_at ? 1 : -1));
    return delay({ items, total: items.length });
  },

  /** PATCH /bookings/{id} { starts_at } — перенос */
  async reschedule(id: string, starts_at: string, _reason = '', asMaster = false): Promise<BookingExpanded> {
    const b = db.bookings().find((x) => x.id === id);
    if (!b) return fail(404, 'Запись не найдена');
    if (b.status !== 'confirmed') return fail(409, 'Перенести можно только активную запись');
    if (isoToMs(b.starts_at) < Date.now()) return fail(409, 'Визит уже прошёл');
    if (!asMaster && b.reschedule_count >= FREE_RESCHEDULES) return fail(409, 'Бесплатный перенос уже использован. Отмените запись или свяжитесь с салоном.');
    const svc = db.services().find((s) => s.id === b.service_id)!;
    const day = db.computeSlots(svc, b.master_id, parseIso(starts_at).date, b.id);
    const slot = day.slots.find((s) => s.starts_at === starts_at);
    if (!slot) return fail(409, 'Это время уже занято. Выберите другое окно.');
    const upd = { starts_at: slot.starts_at, ends_at: slot.ends_at, reschedule_count: b.reschedule_count + (asMaster ? 0 : 1) };
    db.patchBooking(id, upd);
    return delay(expand({ ...b, ...upd }));
  },

  /** POST /bookings/{id}/pay { method } — оплата предоплаты (в демо имитируется) */
  async pay(id: string, method: PaymentMethod): Promise<BookingExpanded> {
    const b = db.bookings().find((x) => x.id === id);
    if (!b) return fail(404, 'Запись не найдена');
    if (b.status !== 'confirmed') return fail(409, 'Запись уже не активна');
    if (b.payment_status !== 'pending') return fail(409, 'Предоплата уже внесена или не требуется');
    const upd = { prepaid: true, prepaid_amount: b.prepay_amount, payment_status: 'paid' as const, payment_method: method };
    db.patchBooking(id, upd);
    return delay(expand({ ...b, ...upd }), 400);
  },

  /** POST /bookings/{id}/cancel — больше чем за 24 ч предоплата возвращается, позже — остаётся у мастера */
  async cancel(id: string, reason = '', asMaster = false): Promise<{ booking: BookingExpanded; deposit_refunded: boolean }> {
    const b = db.bookings().find((x) => x.id === id);
    if (!b) return fail(404, 'Запись не найдена');
    if (b.status !== 'confirmed') return fail(409, 'Запись уже не активна');
    const hoursLeft = (isoToMs(b.starts_at) - Date.now()) / 3_600_000;
    const paid = b.payment_status === 'paid';
    // отменил мастер — предоплата возвращается всегда
    const refunded = !paid || asMaster || hoursLeft >= FREE_CANCEL_HOURS;
    const upd = {
      status: 'cancelled' as const,
      cancelled_by: asMaster ? ('master' as const) : ('client' as const),
      cancel_reason: reason.trim(),
      payment_status: paid ? (refunded ? ('refunded' as const) : ('kept' as const)) : ('not_required' as const),
    };
    db.patchBooking(id, upd);
    return delay({ booking: expand({ ...b, ...upd }), deposit_refunded: refunded });
  },

  /** POST /bookings/{id}/confirm — в демо записи подтверждаются сразу */
  async confirm(id: string): Promise<BookingExpanded> {
    const b = db.bookings().find((x) => x.id === id);
    if (!b) return fail(404, 'Запись не найдена');
    return delay(expand(b), 150);
  },

  /** PATCH /bookings/{id} { status } — для кабинета мастера (не пришёл / визит состоялся) */
  async setStatus(id: string, status: BookingStatus): Promise<BookingExpanded> {
    const b = db.bookings().find((x) => x.id === id);
    if (!b) return fail(404, 'Запись не найдена');
    if ((status === 'no_show' || status === 'completed') && isoToMs(b.starts_at) > Date.now()) {
      return fail(409, 'Отметить визит можно только после его начала');
    }
    // неявка — предоплата остаётся у мастера
    const upd = status === 'no_show' && b.payment_status === 'paid' ? { status, payment_status: 'kept' as const } : { status };
    db.patchBooking(id, upd);
    return delay(expand({ ...b, ...upd }), 200);
  },

  /** Демо-клиент, чьи записи видны в кабинете сразу */
  demoClient: () => ({ ...DEMO_CLIENT, name: dataName(DEMO_CLIENT.name) }),

  /** Профиль клиента на устройстве — чтобы не вводить имя и телефон заново */
  profile(): { name: string; phone: string } | null {
    return storage.get<{ name: string; phone: string }>('client_profile') ?? null;
  },
};
