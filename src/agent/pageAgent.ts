import { api } from '@/api';
import type { ServerOption, ServerProposal, ServerReply } from '@/api/remote/agent';
import type { City, Lang } from '@/types';
import { addDays, isoToMs, nowAlmaty, todayKey } from '@/lib/dates';
import { getSample } from './llm';
import type { Role } from './engine';

/**
 * Полноценный помощник прямо в артефакте Claude: страница даёт Claude свои функции (capability `sample`
 * с `tools`), он сам выбирает, что вызвать, и пишет ответ. Данные — те же, что видит сайт; работает
 * на аккаунте Claude того, кто открыл страницу, без ключа API. Ничего не меняет сам: propose_* только
 * готовят действие, человек подтверждает кнопкой. Ответ в том же виде, что у серверного помощника.
 */

type Tool = { name: string; description: string; inputSchema?: Record<string, unknown>; execute: (input: Record<string, unknown>) => unknown };
type SampleWithTools = ((input: Array<{ role: 'user' | 'assistant'; content: string }>, opts: Record<string, unknown>) => Promise<{ text: string }>) & {
  limits?: () => Promise<{ tools?: { maxCount: number } }>;
};

const RULES = `You are "Genesis assistant", the AI helper of Genesis — a booking platform for beauty salons and independent specialists in Almaty and Astana (Kazakhstan). You run inside the Genesis page and see its data only through your tools.

- Before naming any salon, specialist, service, price, address, opening hours or free time, get it from a tool in this conversation. Never invent or guess them, and never add discounts or promises no tool returned.
- You never book, move, cancel, publish or send anything yourself: call the matching propose_* tool, then ask the user to confirm (Russian: end with «Подтверждаете?», Kazakh: «Растайсыз ба?», English: "Shall I confirm?"). The user presses the Confirm button on the page.
- If nothing fits, apologise briefly and offer the nearest real alternative a tool returned. If the request is unclear, ask exactly one short question.
- Reply in the language of the user's last message (Russian, Kazakh or English; a mixed message — the language most of it is in). Russian: «вы». Kazakh: «Сіз». Greet only in your first reply.
- 1–3 short sentences, at most one emoji (usually none), every sentence capitalised and ending with punctuation. Prices like "5 000 ₸". Dates relative to today when close ("завтра в 18:30").
- Cards with the options are shown under your text automatically: name only the best one or two.
- Never ask for card numbers, CVV, passwords or SMS codes — payment is only on the site's prepayment screen. Only beauty and bookings; health questions — no diagnosis, advise a doctor or dermatologist.
- Write only the reply to the user — no notes about tools.`;

const CATEGORIES = ['hair', 'nails', 'brows', 'makeup', 'face', 'epilation', 'barber', 'tattoo', 'piercing'];
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const num = (v: unknown) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v));

export interface PageCtx {
  role: Role;
  city: City;
  lang: Lang;
}

let toolsOk: Promise<boolean> | null = null;

/** Есть ли в этом окне Claude с функциями страницы (артефакт на claude.ai) */
async function available(): Promise<SampleWithTools | null> {
  const sample = (await getSample()) as unknown as SampleWithTools | null;
  if (!sample) return null;
  toolsOk ??= (sample.limits ? sample.limits().then((l) => !!l.tools).catch(() => false) : Promise.resolve(false));
  return (await toolsOk) ? sample : null;
}

function brief(b: Awaited<ReturnType<typeof api.bookings.listMine>>['items'][number]) {
  return {
    booking_id: b.id, service: b.service.name, master: b.master.name, salon: b.salon?.name ?? null, starts_at: b.starts_at,
    payment_status: b.payment_status, prepaid_amount: b.prepaid_amount, reschedules_left: Math.max(0, 1 - b.reschedule_count),
    hours_until_visit: Math.round((isoToMs(b.starts_at) - Date.now()) / 360_000) / 10,
  };
}

function buildTools(ctx: PageCtx, out: { options: ServerOption[]; proposal: ServerProposal | null }): Tool[] {
  // от ближайшей — как на сервере, чтобы «ближайшая запись» была первой
  const upcoming = async () => (await api.bookings.listMine()).items.filter((b) => b.status === 'confirmed' && isoToMs(b.starts_at) > Date.now()).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const client: Tool[] = [
    {
      name: 'find_slots',
      description: 'Real free booking slots. Returns options with service_id, master_id, starts_at (needed by propose_booking), salon or specialist, district, price and prepayment. Filter by category and/or service name words in any language.',
      inputSchema: {
        type: 'object',
        properties: {
          city: { type: 'string', enum: ['almaty', 'astana'] }, category: { type: 'string', enum: CATEGORIES }, service_query: { type: 'string' },
          date_from: { type: 'string', description: 'YYYY-MM-DD' }, days: { type: 'integer' }, time_from: { type: 'string', description: 'HH:MM' }, time_to: { type: 'string', description: 'HH:MM' },
          district: { type: 'string' }, price_max: { type: 'integer' }, salon_or_master: { type: 'string' }, limit: { type: 'integer' },
        },
        required: ['city'],
      },
      async execute(i) {
        const options = await api.agent.find({
          city: (str(i.city) as City) ?? ctx.city, category: str(i.category), service_query: str(i.service_query), date_from: str(i.date_from), days: num(i.days),
          time_from: str(i.time_from), time_to: str(i.time_to), district: str(i.district), price_max: num(i.price_max), salon_or_master: str(i.salon_or_master), limit: num(i.limit),
        });
        out.options = options;
        return { options };
      },
    },
    {
      name: 'salon_info',
      description: "Address, district, phone, today's hours and cheapest services of a salon or independent specialist by name.",
      inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
      async execute(i) {
        const q = String(i.name ?? '').toLowerCase();
        const salon = (await api.salons.list({ city: ctx.city })).items.find((s) => s.name.toLowerCase().includes(q)) ?? (await api.salons.list({ city: ctx.city === 'almaty' ? 'astana' : 'almaty' })).items.find((s) => s.name.toLowerCase().includes(q));
        if (salon) {
          const d = await api.salons.get(salon.id);
          const wd = String(((new Date(`${todayKey()}T12:00:00+05:00`).getUTCDay() + 6) % 7) + 1) as keyof typeof salon.working_hours;
          return { kind: 'salon', id: salon.id, name: salon.name, district: salon.district, address: salon.address, phone: salon.phone, open_today: salon.working_hours[wd], prepay_policy: salon.prepay_policy, services: [...d.services].sort((a, b) => a.price - b.price).slice(0, 8).map((s) => ({ name: s.name, price: s.price })) };
        }
        const m = (await api.masters.list({ city: ctx.city, kind: 'private' })).items.find((x) => x.name.toLowerCase().includes(q));
        if (!m) throw new Error('not found — use find_slots or ask for the exact name');
        const d = await api.masters.get(m.id);
        return { kind: 'independent_specialist', id: m.id, name: m.name, district: m.district, address: m.address, phone: m.phone, home_visit: m.home_visit, working_hours: m.working_hours, services: [...d.services].sort((a, b) => a.price - b.price).slice(0, 8).map((s) => ({ name: s.name, price: s.price })) };
      },
    },
    {
      name: 'propose_booking',
      description: 'Check that a slot from find_slots is still free and prepare it for confirmation. Does NOT book.',
      inputSchema: { type: 'object', properties: { service_id: { type: 'string' }, master_id: { type: 'string' }, starts_at: { type: 'string' } }, required: ['service_id', 'master_id', 'starts_at'] },
      async execute(i) {
        const o = await api.agent.stillFree(String(i.service_id), String(i.master_id), String(i.starts_at));
        if (!o) throw new Error('slot is no longer free — call find_slots for the nearest alternative');
        out.proposal = { kind: 'booking', ...o };
        return { proposal: o, needs_user_confirmation: true };
      },
    },
    {
      name: 'my_bookings',
      description: "The user's upcoming bookings made on this device: booking_id, service, specialist, time, prepayment, reschedules left.",
      async execute() {
        return { bookings: (await upcoming()).map(brief) };
      },
    },
    {
      name: 'reschedule_options',
      description: 'Free times with the same specialist for moving one booking (one free reschedule per booking).',
      inputSchema: { type: 'object', properties: { booking_id: { type: 'string' } }, required: ['booking_id'] },
      async execute(i) {
        const b = (await upcoming()).find((x) => x.id === String(i.booking_id));
        if (!b) throw new Error('booking not found — call my_bookings');
        if (b.reschedule_count >= 1) throw new Error('free reschedule already used — the user can cancel or contact the salon');
        return { booking: brief(b), free_times: await api.agent.masterSlots(b.master_id, b.service_id, b.id, 5) };
      },
    },
    {
      name: 'propose_reschedule',
      description: 'Prepare moving a booking to a time from reschedule_options. Does NOT move it.',
      inputSchema: { type: 'object', properties: { booking_id: { type: 'string' }, starts_at: { type: 'string' } }, required: ['booking_id', 'starts_at'] },
      async execute(i) {
        const b = (await upcoming()).find((x) => x.id === String(i.booking_id));
        if (!b) throw new Error('booking not found — call my_bookings');
        const times = await api.agent.masterSlots(b.master_id, b.service_id, b.id, 20);
        if (!times.some((t) => isoToMs(t) === isoToMs(String(i.starts_at)))) throw new Error('time is not free — call reschedule_options');
        out.proposal = { kind: 'reschedule', booking_id: b.id, new_starts_at: String(i.starts_at), service: b.service.name, master: b.master.name };
        return { proposal: out.proposal, needs_user_confirmation: true };
      },
    },
    {
      name: 'propose_cancel',
      description: 'Prepare cancelling a booking and tell whether the prepayment is refunded (more than 24 h before the visit) or kept. Does NOT cancel.',
      inputSchema: { type: 'object', properties: { booking_id: { type: 'string' } }, required: ['booking_id'] },
      async execute(i) {
        const b = (await upcoming()).find((x) => x.id === String(i.booking_id));
        if (!b) throw new Error('booking not found — call my_bookings');
        const refunded = b.payment_status !== 'paid' || isoToMs(b.starts_at) - Date.now() >= 24 * 3_600_000;
        out.proposal = { kind: 'cancel', booking_id: b.id, deposit_refunded: refunded, service: b.service.name, master: b.master.name, starts_at: b.starts_at };
        return { proposal: out.proposal, needs_user_confirmation: true };
      },
    },
  ];
  if (ctx.role !== 'master') return client;
  return [
    {
      name: 'business_summary',
      description: 'Revenue, bookings, completed, no-shows, average check and most popular services for the last N days (1 = today).',
      inputSchema: { type: 'object', properties: { days: { type: 'integer' } }, required: ['days'] },
      async execute(i) {
        const days = Math.min(Math.max(num(i.days) ?? 7, 1), 90);
        const st = await api.business.stats({ from: addDays(todayKey(), 1 - days), to: todayKey() });
        const { by_day, top_services, ...rest } = st;
        const sorted = [...by_day].sort((a, b) => b.bookings - a.bookings);
        return { ...rest, top_services: [...top_services].sort((a, b) => b.count - a.count).slice(0, 3), busiest_day: sorted[0], quietest_day: sorted[sorted.length - 1] };
      },
    },
    {
      name: 'empty_windows',
      description: "Free gaps in the specialists' schedule on a date (YYYY-MM-DD, default today) with the service used to measure them.",
      inputSchema: { type: 'object', properties: { date: { type: 'string' } } },
      async execute(i) {
        const { salon } = await api.business.me();
        const wins = await api.agent.freeWindows(salon?.id ?? '', str(i.date) ?? todayKey());
        return { windows: wins.map((w) => ({ master_id: w.master.id, master: w.master.name, service_id: w.service.id, service: w.service.name, price: w.service.price, free_starts: w.starts_at })) };
      },
    },
    {
      name: 'propose_hot_slot',
      description: 'Prepare a discounted hot slot for a free window from empty_windows. Does NOT publish it.',
      inputSchema: { type: 'object', properties: { master_id: { type: 'string' }, service_id: { type: 'string' }, starts_at: { type: 'string' }, discount_pct: { type: 'integer' } }, required: ['master_id', 'service_id', 'starts_at'] },
      async execute(i) {
        const o = await api.agent.stillFree(String(i.service_id), String(i.master_id), String(i.starts_at));
        if (!o) throw new Error('window is not free — call empty_windows again');
        const pct = Math.min(Math.max(num(i.discount_pct) ?? 15, 5), 50);
        out.proposal = { kind: 'hot_slot', master_id: o.master_id, service_id: o.service_id, starts_at: o.starts_at, discount_pct: pct, hot_price: Math.round((o.price * (100 - pct)) / 100 / 100) * 100 };
        return { proposal: { ...out.proposal, price: o.price, master: o.master, service: o.service }, needs_user_confirmation: true };
      },
    },
    {
      name: 'lapsed_clients',
      description: 'Clients who have not visited for more than 45 days and have no upcoming booking — to suggest a reminder (owner confirms sending).',
      async execute() {
        const lapsed = (await api.business.clients()).items.filter((c) => c.is_lapsed);
        if (lapsed.length) out.proposal = { kind: 'remind', phones: lapsed.map((c) => c.phone), count: lapsed.length };
        return { lapsed: lapsed.length, examples: lapsed.slice(0, 3).map((c) => ({ name: c.name, last_visit_at: c.last_visit_at })), needs_user_confirmation: lapsed.length > 0 };
      },
    },
    client[1],
  ];
}

/**
 * Ответ Claude с функциями страницы. null — Claude здесь нет (не артефакт, не разрешили,
 * нет функций) или вызов не удался: тогда отвечают сценарии сайта.
 */
export async function pageChat(history: Array<{ role: 'user' | 'assistant'; content: string }>, ctx: PageCtx): Promise<ServerReply | null> {
  const sample = await available();
  if (!sample) return null;
  const out: { options: ServerOption[]; proposal: ServerProposal | null } = { options: [], proposal: null };
  const now = nowAlmaty();
  const context = `Today is ${now.date}, time in Almaty ${String(Math.floor(now.minutes / 60)).padStart(2, '0')}:${String(now.minutes % 60).padStart(2, '0')} (UTC+5). City on the site: ${ctx.city}. You are talking to ${ctx.role === 'master' ? 'a salon owner in their dashboard' : 'a client'}. Site language: ${ctx.lang}.`;
  // с инструментами текст всех раундов идёт одной строкой; ответ пользователю — то, что после последнего вызова
  let written = '';
  let cut = 0;
  const used: string[] = [];
  const tools = buildTools(ctx, out).map((t) => ({
    ...t,
    execute: (input: Record<string, unknown>) => {
      cut = written.length;
      used.push(t.name);
      return t.execute(input);
    },
  }));
  try {
    const { text } = await sample([{ role: 'user', content: `${RULES}\n\n${context}\n\n(The conversation follows.)` }, ...history.slice(-16)], {
      tools,
      modelTier: 'quick',
      cache: false,
      onText: ({ text: t }: { text: string }) => {
        written = t;
      },
    });
    return { text: text.slice(cut).trim() || text.trim(), options: out.options, proposal: out.proposal, tools_used: used, refused: false };
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'not_granted' || code === 'sampling_disabled' || code === 'tools_unavailable' || code === 'not_declared' || code === 'capability_disabled' || code === 'capability_removed') toolsOk = Promise.resolve(false);
    return null;
  }
}
