import type { LocalizedText, BookingExpanded, BusinessBookingsQuery, BusinessStats, Client, ClientHistory, Master, PrepayPolicy, Salon, Schedule, Service, TimeOff } from '@/types';
import { SALON_IDS } from '@/data';
import { AI_DIALOGS, AI_REMINDERS, AI_WAITLIST } from '@/data/aiDemo';
import { db } from './db';
import { delay, fail } from './client';
import { addDays, diffDays, isoToMs, parseIso, todayKey } from '@/lib/dates';
import { hhmmToMin, nowIso } from '@/lib/dates';
import { normalizePhone, validateKzPhone } from '@/lib/phone';
import { storage } from '@/lib/storage';
import { dataName } from '@/lib/translit';

/**
 * Кабинет мастера/салона. В демо — без логина, от лица салона «Сая Beauty Room».
 * После подключения бэкенда salon_id будет браться из токена.
 */
export const DEMO_SALON_ID = SALON_IDS.saya;
const LAPSED_DAYS = 45;

function expandAll(salonId: string) {
  const services = db.services();
  const masters = db.masters();
  const salon = db.salons().find((s) => s.id === salonId) ?? null;
  return db
    .bookings()
    .filter((b) => b.salon_id === salonId)
    .map((b) => ({ ...b, client_name: dataName(b.client_name), service: services.find((s) => s.id === b.service_id)!, master: masters.find((m) => m.id === b.master_id)!, salon }));
}

export const business = {
  /** Закрытое время, автоподтверждение и доступ мастеров — только с сервером (в демо разделы скрыты) */
  timeOff: (): Promise<TimeOff[]> => delay([]),
  addTimeOff: (_t: Omit<TimeOff, 'id'>): Promise<TimeOff> => fail(501, 'Доступно при работе с сервером'),
  removeTimeOff: (_id: string): Promise<void> => fail(501, 'Доступно при работе с сервером'),
  setAutoConfirm: (_master_id: string, _v: boolean): Promise<{ auto_confirm: boolean }> => fail(501, 'Доступно при работе с сервером'),
  setMasterPhone: (_master_id: string, _phone: string | null): Promise<{ master_id: string; phone: string | null; has_account: boolean }> => fail(501, 'Доступно при работе с сервером'),

  /** GET /business/me */
  /** kind: salon — кабинет салона, private — частного мастера (только с бэкендом; в демо — всегда салон) */
  async me(): Promise<{ kind: 'salon' | 'private' | 'staff'; salon: Salon | null; masters: Master[] }> {
    const salon = db.salons().find((s) => s.id === DEMO_SALON_ID)!;
    return delay({ kind: 'salon' as const, salon, masters: db.masters().filter((m) => m.salon_id === DEMO_SALON_ID) });
  },

  /** GET /business/bookings?from=&to=&master_id=&status=&service_id=&category=&q= */
  async bookings(params: BusinessBookingsQuery): Promise<{ items: BookingExpanded[]; total: number }> {
    const needle = (params.q ?? '').trim().toLowerCase();
    const digits = needle.replace(/\D/g, '');
    let items = expandAll(DEMO_SALON_ID).filter((b) => {
      const d = b.starts_at.slice(0, 10);
      return d >= params.from && d <= params.to;
    });
    if (params.master_id) items = items.filter((b) => b.master_id === params.master_id);
    if (params.status) items = items.filter((b) => b.status === params.status);
    if (params.service_id) items = items.filter((b) => b.service_id === params.service_id);
    if (params.category) items = items.filter((b) => b.service.category === params.category);
    if (needle) items = items.filter((b) => b.client_name.toLowerCase().includes(needle) || (digits.length >= 3 && b.phone.includes(digits)));
    items.sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1));
    return delay({ items, total: items.length });
  },

  /** GET /business/clients/{phone} — история клиента */
  async clientHistory(phone: string): Promise<ClientHistory> {
    const p = normalizePhone(phone);
    const rows = expandAll(DEMO_SALON_ID).filter((b) => b.phone === p).sort((a, b) => (a.starts_at < b.starts_at ? 1 : -1));
    if (!rows.length) return fail(404, 'Клиент не найден');
    const done = rows.filter((b) => b.status === 'completed');
    const spent = done.reduce((a, b) => a + b.price, 0);
    const top = new Map<string, { service_id: string; name: LocalizedText; count: number; revenue: number }>();
    for (const b of done) {
      const cur = top.get(b.service_id) ?? { service_id: b.service_id, name: b.service.name, count: 0, revenue: 0 };
      cur.count++;
      cur.revenue += b.price;
      top.set(b.service_id, cur);
    }
    const now = Date.now();
    const upcoming = rows.filter((b) => b.status === 'confirmed' && isoToMs(b.starts_at) > now).map((b) => b.starts_at).sort();
    return delay({
      phone: p,
      name: rows[0].client_name,
      visits: done.length,
      no_shows: rows.filter((b) => b.status === 'no_show').length,
      cancelled: rows.filter((b) => b.status === 'cancelled').length,
      total_spent: spent,
      avg_check: done.length ? Math.round(spent / done.length) : 0,
      first_visit_at: done.length ? done[done.length - 1].starts_at : null,
      last_visit_at: done.length ? done[0].starts_at : null,
      next_visit_at: upcoming[0] ?? null,
      favorite_services: [...top.values()].sort((a, b) => b.count - a.count || b.revenue - a.revenue).slice(0, 3),
      bookings: rows,
    });
  },

  /** GET /business/stats?from=&to= */
  async stats(params: { from: string; to: string }): Promise<BusinessStats> {
    const all = expandAll(DEMO_SALON_ID).filter((b) => {
      const d = b.starts_at.slice(0, 10);
      return d >= params.from && d <= params.to;
    });
    const completed = all.filter((b) => b.status === 'completed');
    const noShow = all.filter((b) => b.status === 'no_show');
    const cancelled = all.filter((b) => b.status === 'cancelled');
    const revenue = completed.reduce((a, b) => a + b.price, 0);
    const days = diffDays(params.to, params.from) + 1;
    const by_day = Array.from({ length: days }, (_, i) => {
      const date = addDays(params.from, i);
      const list = all.filter((b) => b.starts_at.startsWith(date) && b.status !== 'cancelled');
      return { date, bookings: list.length, revenue: list.filter((b) => b.status === 'completed').reduce((a, b) => a + b.price, 0) };
    });
    const top = new Map<string, { service_id: string; name: LocalizedText; count: number; revenue: number }>();
    for (const b of completed) {
      const cur = top.get(b.service_id) ?? { service_id: b.service_id, name: b.service.name, count: 0, revenue: 0 };
      cur.count++;
      cur.revenue += b.price;
      top.set(b.service_id, cur);
    }
    const finished = completed.length + noShow.length;
    return delay({
      period_from: params.from,
      period_to: params.to,
      bookings_total: all.length,
      bookings_completed: completed.length,
      bookings_cancelled: cancelled.length,
      bookings_no_show: noShow.length,
      revenue,
      no_show_rate: finished ? noShow.length / finished : 0,
      prepay_saved: noShow.reduce((a, b) => a + b.prepaid_amount, 0),
      avg_check: completed.length ? Math.round(revenue / completed.length) : 0,
      by_day,
      top_services: [...top.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    });
  },

  /** GET /business/clients */
  async clients(): Promise<{ items: Client[]; total: number }> {
    const now = Date.now();
    const today = todayKey();
    const map = new Map<string, Client>();
    for (const b of expandAll(DEMO_SALON_ID)) {
      const c = map.get(b.phone) ?? { phone: b.phone, name: dataName(b.client_name), visits: 0, no_shows: 0, total_spent: 0, last_visit_at: null, next_visit_at: null, is_lapsed: false };
      const t = isoToMs(b.starts_at);
      if (b.status === 'completed') {
        c.visits++;
        c.total_spent += b.price;
        if (!c.last_visit_at || b.starts_at > c.last_visit_at) c.last_visit_at = b.starts_at;
      }
      if (b.status === 'no_show') c.no_shows++;
      if (b.status === 'confirmed' && t > now && (!c.next_visit_at || b.starts_at < c.next_visit_at)) c.next_visit_at = b.starts_at;
      map.set(b.phone, c);
    }
    const items = [...map.values()]
      .filter((c) => c.visits > 0 || c.next_visit_at)
      .map((c) => ({ ...c, is_lapsed: !c.next_visit_at && !!c.last_visit_at && diffDays(today, parseIso(c.last_visit_at).date) > LAPSED_DAYS }))
      .sort((a, b) => (b.last_visit_at ?? '').localeCompare(a.last_visit_at ?? ''));
    return delay({ items, total: items.length });
  },

  /** GET /business/services */
  async services(): Promise<{ items: Service[]; total: number }> {
    const items = db.services().filter((s) => s.salon_id === DEMO_SALON_ID);
    return delay({ items, total: items.length });
  },

  /** PATCH /business/services/{id} */
  async updateService(id: string, patch: Partial<Pick<Service, 'name' | 'price' | 'duration_min' | 'prepay_override' | 'is_active' | 'master_ids' | 'category' | 'description'>>): Promise<Service> {
    const s = db.services().find((x) => x.id === id && x.salon_id === DEMO_SALON_ID);
    if (!s) return fail(404, 'Услуга не найдена');
    const err = validateService({ ...s, ...patch });
    if (err) return fail(422, err);
    db.patchService(id, patch);
    return delay(db.services().find((x) => x.id === id)!, 250);
  },

  /** POST /business/services */
  async createService(data: Pick<Service, 'name' | 'category' | 'description' | 'price' | 'duration_min' | 'prepay_override' | 'master_ids'>): Promise<Service> {
    const ink = data.category === 'tattoo' || data.category === 'piercing';
    const svc: Service = {
      price_unit: 'service',
      requires_consultation: false,
      consultation_service_id: null,
      min_age: ink ? 18 : null,
      minor_with_parent: data.category === 'piercing',
      needs_reference: ink,
      ...data,
      prepay_amount: 0,
      id: crypto.randomUUID?.() ?? String(Date.now()),
      salon_id: DEMO_SALON_ID,
      is_active: true,
    };
    const err = validateService(svc);
    if (err) return fail(422, err);
    db.addService(svc);
    return delay(db.services().find((x) => x.id === svc.id) ?? svc, 250);
  },

  /** POST /business/hot-slots — горящее окно со скидкой (в демо — запись на устройстве) */
  async postHotSlot(slot: { master_id: string; service_id: string; starts_at: string; discount_pct: number; price: number }): Promise<{ id: string }> {
    const list = storage.get<unknown[]>('hot_slots', []) ?? [];
    const id = crypto.randomUUID?.() ?? String(Date.now());
    storage.set('hot_slots', [...list, { ...slot, id, created_at: nowIso() }]);
    return delay({ id }, 300);
  },

  /** POST /business/reminders — напомнить клиентам, которые давно не приходили (в демо сообщения не уходят) */
  async remindLapsed(phones: string[]): Promise<{ queued: number }> {
    const list = storage.get<unknown[]>('reminders_queued', []) ?? [];
    storage.set('reminders_queued', [...list, { phones, created_at: nowIso() }]);
    return delay({ queued: phones.length }, 300);
  },

  /** GET /business/photos — фото салона, загруженные владельцем (data:URL в демо, URL после POST /uploads) */
  async photos(): Promise<string[]> {
    return delay(db.salonPhotos(DEMO_SALON_ID));
  },

  /** PUT /business/photos — заменить список фото (до 4) */
  async setPhotos(list: string[]): Promise<string[]> {
    if (list.length > 4) return fail(422, 'Можно загрузить до 4 фото');
    if (!db.setSalonPhotos(DEMO_SALON_ID, list)) return fail(507, 'Не удалось сохранить фото на устройстве');
    return delay(list, 300);
  },

  /** GET /business/prepay-policy — правило предоплаты салона */
  async prepayPolicy(): Promise<PrepayPolicy> {
    return delay(db.prepayPolicy(DEMO_SALON_ID)!);
  },

  /** PUT /business/prepay-policy */
  async updatePrepayPolicy(p: PrepayPolicy): Promise<PrepayPolicy> {
    if (p.mode === 'fixed' && (p.amount < 500 || p.amount > 20000)) return fail(422, 'Фиксированная предоплата — от 500 до 20 000 ₸');
    if (p.mode === 'percent' && (p.percent < 10 || p.percent > 50)) return fail(422, 'Процент предоплаты — от 10 до 50');
    db.setPrepayPolicy(DEMO_SALON_ID, p);
    return delay(p, 250);
  },

  /** PUT /business/masters/{id}/schedule */
  async updateSchedule(s: Schedule): Promise<Schedule> {
    const m = db.masters().find((x) => x.id === s.master_id && x.salon_id === DEMO_SALON_ID);
    if (!m) return fail(404, 'Мастер не найден');
    if (!s.working_days.length) return fail(422, 'Выберите хотя бы один рабочий день');
    if (hhmmToMin(s.working_hours.start) >= hhmmToMin(s.working_hours.end)) return fail(422, 'Начало рабочего дня должно быть раньше конца');
    if (s.break_hours && hhmmToMin(s.break_hours.start) >= hhmmToMin(s.break_hours.end)) return fail(422, 'Перерыв указан неверно');
    db.setSchedule(s);
    return delay(s, 250);
  },

  /** Макет ИИ-администратора — статичные примеры */
  async aiFeed() {
    return delay({ dialogs: AI_DIALOGS, reminders: AI_REMINDERS, waitlist: AI_WAITLIST });
  },

  /** POST /leads — заявка на подключение с лендинга «Для бизнеса» */
  async createLead(lead: { name: string; phone: string; kind: 'salon' | 'private' | 'home'; masters_count: number; district: string | null }): Promise<{ id: string; created_at: string }> {
    if (lead.name.trim().length < 2) return fail(422, 'Укажите название салона или имя');
    if (validateKzPhone(lead.phone)) return fail(422, 'Укажите телефон в формате +7 7XX XXX XX XX');
    const saved = { ...lead, phone: normalizePhone(lead.phone), id: crypto.randomUUID?.() ?? String(Date.now()), created_at: nowIso() };
    const leads = storage.get<unknown[]>('leads', []) ?? [];
    storage.set('leads', [...leads, saved]);
    return delay({ id: saved.id, created_at: saved.created_at }, 600);
  },

  /** Сброс всех демо-данных на устройстве */
  async resetDemo(): Promise<void> {
    db.resetDemo();
    return delay(undefined, 200);
  },
};

function validateService(s: Pick<Service, 'name' | 'price' | 'duration_min' | 'prepay_override' | 'master_ids'>): string | null {
  if (!Object.values(s.name).some((v) => v.trim())) return 'Укажите название услуги';
  if (!Number.isInteger(s.price) || s.price <= 0) return 'Цена — целое число тенге больше нуля';
  if (!Number.isInteger(s.duration_min) || s.duration_min < 15 || s.duration_min % 15 !== 0) return 'Длительность — от 15 минут, шаг 15 минут';
  if (s.prepay_override != null && (s.prepay_override < 0 || s.prepay_override > s.price)) return 'Предоплата не может быть больше цены услуги';
  if (!s.master_ids.length) return 'Назначьте хотя бы одного мастера';
  return null;
}
