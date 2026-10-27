import { dataAddress, dataName } from '@/lib/translit';
import type { BookingExpanded, Category, City, Lang } from '@/types';
import { api, FREE_CANCEL_HOURS, FREE_RESCHEDULES, toApiError, type AgentOption } from '@/api';
import { DEMO_SALON_ID } from '@/api/business';
import { addDays, isoToMs, minToHHMM, parseIso, todayKey, weekdayOf, dayOfMonth, monthOf } from '@/lib/dates';
import { formatNumber } from '@/lib/format';
import { twoGisRouteUrl } from '@/lib/twogis';
import { displayPhone } from '@/lib/phone';
import { TAG_LABEL } from '@/data/photoTags';
import { ru as ruDict } from '@/i18n/ru';
import { kk as kkDict } from '@/i18n/kk';
import { en as enDict } from '@/i18n/en';
import { at, tidy } from './texts';
import type { ServerOption, ServerReply } from '@/api/remote/agent';
import { detectLang } from './lang';
import { parse, type Parsed } from './parse';

/** ИИ-агент Genesis: консьерж для клиентов и администратор для мастеров. Ответы — только по реальным данным сайта. */
export type Role = 'client' | 'master';

export interface CardRef { master_id: string; salon_id: string | null; service_id: string; starts_at: string; city: City }
export type ChatAction =
  | { t: 'pick'; ref: CardRef }
  | { t: 'confirmBook'; ref: CardRef }
  | { t: 'navigate'; href: string }
  | { t: 'link'; href: string }
  | { t: 'reschedPick'; bookingId: string }
  | { t: 'reschedSlot'; bookingId: string; startsAt: string }
  | { t: 'confirmResched'; bookingId: string; startsAt: string }
  | { t: 'cancelPick'; bookingId: string }
  | { t: 'confirmCancel'; bookingId: string }
  | { t: 'attach' }
  | { t: 'send'; text: string }
  | { t: 'contact'; salonId?: string | null }
  | { t: 'hot'; masterId: string; serviceId: string; startsAt: string }
  | { t: 'confirmHot'; masterId: string; serviceId: string; startsAt: string; pct?: number }
  | { t: 'remind' }
  | { t: 'confirmRemind'; phones: string[] }
  | { t: 'copy'; text: string };

export interface ChatCard {
  id: string;
  title: string;
  sub: string;
  meta?: string;
  price?: string;
  when?: string;
  rating?: number;
  match?: number;
  cover: { theme: Category; seed: string };
  action?: { label: string; action: ChatAction };
}
export interface ChatButton { label: string; action: ChatAction; primary?: boolean }
export interface ChatMsg {
  id: string;
  from: 'user' | 'agent';
  text: string;
  lang: Lang;
  cards?: ChatCard[];
  buttons?: ChatButton[];
  image?: string;
  /** салоны из карточек вариантов */
  salonIds?: string[];
  /** салон, о котором шла речь — для «Связаться с салоном» */
  salonId?: string | null;
}

export interface Ctx {
  role: Role;
  /** язык разговора: язык последнего сообщения пользователя */
  lang: Lang;
  city: City;
  /** первое сообщение агента в диалоге — с приветствием */
  first: boolean;
  /** салон со страницы, где открыт чат */
  pageSalonId?: string | null;
  /** салоны из последних предложенных вариантов — для уточнения «о каком салоне речь?» */
  recentSalonIds?: string[];
}

export interface Reply {
  msg: ChatMsg;
  /** куда перейти (запись, статистика) */
  navigate?: string;
  /** черновик для Claude: шаблон уже соблюдает правила; Claude может переформулировать */
  draft: string;
}

const uid = () => (crypto.randomUUID?.() ?? String(Math.random())).slice(0, 12);
const D: Record<Lang, Record<string, string>> = { ru: ruDict, kk: kkDict, en: enDict };
const price = (n: number) => `${formatNumber(n)} ₸`;
const loc = (x: { ru: string; kk: string; en: string }, lang: Lang) => x[lang] || x.ru;

/** «завтра в 18:30», «пт, 24 октября в 11:00» — на языке ответа */
export function fmtWhen(iso: string, lang: Lang): string {
  const { date, minutes } = parseIso(iso);
  const time = minToHHMM(minutes);
  const today = todayKey();
  const word = date === today ? at(lang, 'when.today') : date === addDays(today, 1) ? at(lang, 'when.tomorrow') : `${D[lang][`weekday.short.${weekdayOf(date)}`]}, ${lang === 'en' ? `${D.en[`month.nom.${monthOf(date)}`]} ${dayOfMonth(date)}` : `${dayOfMonth(date)} ${D[lang][`month.gen.${monthOf(date)}`]}`}`;
  return lang === 'kk' ? `${word}, ${time}` : `${word} ${at(lang, 'at')} ${time}`;
}

function optionCard(o: AgentOption, lang: Lang): ChatCard {
  const ref: CardRef = { master_id: o.master.id, salon_id: o.salon?.id ?? null, service_id: o.service.id, starts_at: o.starts_at, city: o.master.city };
  return {
    id: `${o.master.id}-${o.starts_at}`,
    title: N(o.salon?.name ?? o.master.name, lang),
    sub: `${loc(o.service.name, lang)} · ${N(o.master.name, lang)}`,
    meta: o.district ? D[lang][`district.${o.district}`] : undefined,
    price: price(o.price),
    when: fmtWhen(o.starts_at, lang),
    rating: o.salon?.rating ?? o.master.rating,
    cover: { theme: o.service.category, seed: o.salon?.id ?? o.master.id },
    action: { label: at(lang, 'btn.choose'), action: { t: 'pick', ref } },
  };
}

const bookHref = (r: CardRef) => `/${r.city}/book?${r.salon_id ? `salon_id=${r.salon_id}&` : ''}master_id=${r.master_id}&service_id=${r.service_id}&starts_at=${encodeURIComponent(r.starts_at)}`;
/** имена и адреса — на языке ответа (латиница в английском) */
const N = (name: string, lang: Lang) => dataName(name, lang);
const contactBtn = (lang: Lang, salonId?: string | null): ChatButton => ({ label: at(lang, 'btn.contact'), action: { t: 'contact', salonId } });

/** Коды услуг: запрошенная и похожие — для честной альтернативы */
const SIMILAR: Record<string, string[]> = {
  nails_design: ['nails_design', 'nails_gel'], nails_gel: ['nails_gel', 'nails_design', 'nails_basic'], nails_ext: ['nails_ext', 'nails_xlong'],
  barber_cut: ['barber_cut', 'barber_combo'], hair_cut: ['hair_cut', 'hair_style'], hair_color: ['hair_color', 'hair_balayage'],
  hair_evening: ['hair_evening', 'hair_style'], makeup_day: ['makeup_day', 'makeup_evening'], makeup_evening: ['makeup_evening', 'makeup_wedding'],
  brows_shape: ['brows_shape', 'brows_lami'], lash_ext: ['lash_ext', 'lash_lami'], face_clean: ['face_clean', 'face_peel'],
  epil_legs_low: ['epil_legs_low', 'epil_legs_full'], epil_bikini: ['epil_bikini'],
};

// ----------------------------------------------------------------------------------- клиент

async function bookFlow(p: Parsed, ctx: Ctx, lang: Lang): Promise<Reply> {
  if (!p.service) {
    const draft = at(lang, 'clarifyService');
    return { draft, msg: msg(lang, draft, { buttons: QUICK_SERVICES(lang) }) };
  }
  const city = p.city ?? ctx.city;
  const base = { city, date: p.date, fromMin: p.fromMin ?? (p.atMin !== undefined ? p.atMin - 30 : undefined), toMin: p.toMin ?? (p.atMin !== undefined ? p.atMin + 90 : undefined), district: p.district, priceMax: p.priceMax };
  const tags = p.service.tags;
  let opts = await api.agent.options({ ...base, codes: [p.service.code], tags, days: p.date ? 1 : 3 });
  let relaxed: string[] = [];
  // честная альтернатива: другая дата → соседние районы → похожая услуга
  if (!opts.length && p.date) { opts = await api.agent.options({ ...base, codes: [p.service.code], tags, date: addDays(p.date, 1), days: 2 }); relaxed = [at(lang, 'when.tomorrow')]; }
  if (!opts.length && p.district) { opts = await api.agent.options({ ...base, district: undefined, codes: [p.service.code], tags, days: 3 }); relaxed = ['district']; }
  if (!opts.length) { opts = await api.agent.options({ ...base, district: undefined, fromMin: undefined, toMin: undefined, codes: SIMILAR[p.service.code] ?? [p.service.code], days: 3 }); relaxed = ['similar']; }
  if (!opts.length) {
    const draft = at(lang, 'optionsNone');
    return { draft, msg: msg(lang, draft, { buttons: [contactBtn(lang)] }) };
  }
  const cards = opts.map((o) => optionCard(o, lang));
  const what = opts.map((o) => `${N(o.salon?.name ?? o.master.name, lang)} — ${fmtWhen(o.starts_at, lang)}, ${price(o.price)}`).join('; ');
  const draft = relaxed.length ? at(lang, 'optionsRelaxed', { alt: what }) : at(lang, 'options', { what });
  const salonIds = [...new Set(opts.map((o) => o.salon?.id).filter((x): x is string => !!x))];
  return { draft, msg: msg(lang, draft, { cards, salonId: opts[0].salon?.id ?? null, salonIds }) };
}

async function pickFlow(ref: CardRef, lang: Lang): Promise<Reply> {
  const svc = (await api.services.list({ salon_id: ref.salon_id ?? undefined, master_id: ref.salon_id ? undefined : ref.master_id })).items.find((s) => s.id === ref.service_id);
  const m = (await api.masters.get(ref.master_id)).master;
  if (!svc) return errorReply(lang, '—');
  const total = svc.price_unit === 'hour' ? svc.price * Math.round(svc.duration_min / 60) : svc.price;
  const draft = at(lang, 'confirmBook', {
    service: loc(svc.name, lang), master: m.name, when: fmtWhen(ref.starts_at, lang), price: price(total),
    prepay: svc.prepay_amount > 0 ? at(lang, 'prepayPart', { amount: price(svc.prepay_amount) }) : '',
  });
  return { draft, msg: msg(lang, draft, { buttons: [{ label: at(lang, 'btn.confirm'), action: { t: 'confirmBook', ref }, primary: true }, { label: at(lang, 'btn.change'), action: { t: 'send', text: loc({ ru: 'Другое время', kk: 'Басқа уақыт', en: 'Another time' }, lang) } }], salonId: ref.salon_id }) };
}

async function freeTodayFlow(ctx: Ctx, lang: Lang): Promise<Reply> {
  const today = todayKey();
  const res = await api.search.list({ city: ctx.city, available_today: true, sort: 'nearest_slot' });
  let items = res.items.filter((i) => i.nearest_slot?.starts_at.startsWith(today)).slice(0, 3);
  let key = 'freeToday';
  if (!items.length) {
    items = (await api.search.list({ city: ctx.city, sort: 'nearest_slot' })).items.filter((i) => i.nearest_slot).slice(0, 3);
    key = 'freeTomorrow';
  }
  const cards: ChatCard[] = items.map((i) => ({
    id: i.id,
    title: N(i.name, lang),
    sub: i.categories.slice(0, 2).map((c) => D[lang][`cat.${c}`]).join(' · '),
    meta: D[lang][`district.${i.district}`],
    price: `${lang === 'en' ? 'from' : lang === 'kk' ? '' : 'от'} ${price(i.min_price)}`.trim(),
    when: i.nearest_slot ? fmtWhen(i.nearest_slot.starts_at, lang) : undefined,
    rating: i.rating,
    cover: { theme: i.categories[0], seed: i.id },
    action: { label: at(lang, 'btn.book'), action: { t: 'navigate', href: `/${i.city}/${i.kind === 'salon' ? 'salon' : 'master'}/${i.id}` } },
  }));
  const draft = at(lang, key);
  return { draft, msg: msg(lang, draft, { cards }) };
}

async function myUpcoming(): Promise<BookingExpanded[]> {
  const r = await api.bookings.listMine();
  return r.items.filter((b) => b.status === 'confirmed' && isoToMs(b.starts_at) > Date.now()).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

function bookingCard(b: BookingExpanded, lang: Lang, action: ChatAction, label: string): ChatCard {
  return {
    id: b.id,
    title: loc(b.service.name, lang),
    sub: `${N(b.salon?.name ?? b.master.name, lang)} · ${N(b.master.name, lang)}`,
    when: fmtWhen(b.starts_at, lang),
    price: price(b.price),
    cover: { theme: b.service.category, seed: b.salon?.id ?? b.master.id },
    action: { label, action },
  };
}

async function reschedFlow(lang: Lang, bookingId?: string): Promise<Reply> {
  const list = await myUpcoming();
  if (!list.length) { const d = at(lang, 'reschedNone'); return { draft: d, msg: msg(lang, d) }; }
  const b = bookingId ? list.find((x) => x.id === bookingId) : list.length === 1 ? list[0] : undefined;
  if (!b) {
    const d = at(lang, 'reschedPick');
    return { draft: d, msg: msg(lang, d, { cards: list.slice(0, 4).map((x) => bookingCard(x, lang, { t: 'reschedPick', bookingId: x.id }, at(lang, 'btn.choose'))) }) };
  }
  if (b.reschedule_count >= FREE_RESCHEDULES) {
    const d = at(lang, 'reschedUsed');
    return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.cancelBooking'), action: { t: 'cancelPick', bookingId: b.id } }, contactBtn(lang, b.salon_id)], salonId: b.salon_id }) };
  }
  const slots = await api.agent.masterSlots(b.master.id, b.service.id, b.id);
  if (!slots.length) { const d = at(lang, 'reschedNoSlots', { master: N(b.master.name, lang) }); return { draft: d, msg: msg(lang, d, { buttons: [contactBtn(lang, b.salon_id)] }) }; }
  const d = at(lang, 'reschedSlots', { master: N(b.master.name, lang) });
  return { draft: d, msg: msg(lang, d, { buttons: slots.map((s) => ({ label: fmtWhen(s, lang), action: { t: 'reschedSlot', bookingId: b.id, startsAt: s } })), salonId: b.salon_id }) };
}

async function cancelFlow(lang: Lang, bookingId?: string): Promise<Reply> {
  const list = await myUpcoming();
  if (!list.length) { const d = at(lang, 'cancelNone'); return { draft: d, msg: msg(lang, d) }; }
  const b = bookingId ? list.find((x) => x.id === bookingId) : list.length === 1 ? list[0] : undefined;
  if (!b) {
    const d = at(lang, 'cancelPick');
    return { draft: d, msg: msg(lang, d, { cards: list.slice(0, 4).map((x) => bookingCard(x, lang, { t: 'cancelPick', bookingId: x.id }, at(lang, 'btn.choose'))) }) };
  }
  const hours = (isoToMs(b.starts_at) - Date.now()) / 3_600_000;
  const vars = { service: loc(b.service.name, lang), when: fmtWhen(b.starts_at, lang), amount: price(b.prepaid_amount) };
  const key = b.payment_status !== 'paid' ? 'cancelConfirmFree' : hours >= FREE_CANCEL_HOURS ? 'cancelConfirmRefund' : 'cancelConfirmKept';
  const d = at(lang, key, vars);
  return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.confirm'), action: { t: 'confirmCancel', bookingId: b.id }, primary: true }, contactBtn(lang, b.salon_id)], salonId: b.salon_id }) };
}

async function eventFlow(p: Parsed, ctx: Ctx, lang: Lang): Promise<Reply> {
  if (!p.date) { const d = at(lang, 'eventAsk'); return { draft: d, msg: msg(lang, d) }; }
  const T = p.atMin ?? p.fromMin ?? 17 * 60;
  const wedding = /свадьб|үйлену|wedding/i.test(lastText);
  const city = p.city ?? ctx.city;
  const nails = await api.agent.options({ city, codes: ['nails_gel', 'nails_design'], date: addDays(p.date, -1), fromMin: 11 * 60, limit: 1, district: p.district });
  const hair = await api.agent.options({ city, codes: ['hair_evening', 'hair_style'], date: p.date, toMin: T - 150, limit: 1, district: p.district });
  const hairEnd = hair[0] ? parseIso(hair[0].starts_at).minutes + hair[0].service.duration_min : T - 150;
  const makeup = await api.agent.options({ city, codes: wedding ? ['makeup_wedding', 'makeup_evening'] : ['makeup_evening', 'makeup_day'], date: p.date, fromMin: hairEnd, toMin: T - 30, limit: 1, district: p.district });
  const parts: Array<[string, AgentOption | undefined]> = [
    [loc({ ru: 'маникюр', kk: 'маникюр', en: 'manicure' }, lang), nails[0]],
    [loc({ ru: 'причёска', kk: 'шаш үлгісі', en: 'hair' }, lang), hair[0]],
    [loc({ ru: 'макияж', kk: 'макияж', en: 'make-up' }, lang), makeup[0]],
  ];
  const found = parts.filter(([, o]) => o).map(([, o]) => o!);
  const missing = parts.filter(([, o]) => !o).map(([n]) => n);
  const when = fmtWhen(`${p.date}T${minToHHMM(T)}:00+05:00`, lang);
  let d = at(lang, 'eventPlan', { when });
  if (missing.length) d += ' ' + at(lang, 'eventPartial', { missing: missing.join(', ') });
  if (!found.length) d = at(lang, 'optionsNone');
  return { draft: d, msg: msg(lang, d, { cards: found.map((o) => optionCard(o, lang)) }) };
}

async function salonInfo(_p: Parsed, text: string, ctx: Ctx, lang: Lang): Promise<Reply> {
  const all = (await api.salons.list({})).items;
  const lower = text.toLowerCase();
  // название могут написать кириллицей или латиницей
  const hit = (name: string) => lower.includes(name.toLowerCase()) || name.toLowerCase().split(/\s+/).filter((w) => w.length > 3).some((w) => lower.includes(w));
  const s = all.find((x) => hit(x.name) || hit(N(x.name, 'en'))) ?? all.find((x) => x.id === ctx.pageSalonId);
  if (!s) {
    // уточняем одним вопросом и сразу предлагаем салоны из последних вариантов
    const ask = loc({ ru: 'адрес и цены', kk: 'мекенжайы мен бағасы', en: 'address and prices' }, lang);
    const recent = (ctx.recentSalonIds ?? []).map((id) => all.find((x) => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x);
    const d = at(lang, 'salonWhich');
    return { draft: d, msg: msg(lang, d, { buttons: recent.map((x) => ({ label: N(x.name, lang), action: { t: 'send', text: `${N(x.name, lang)}: ${ask}` } })) }) };
  }
  const det = await api.salons.get(s.id);
  const wd = String(weekdayOf(todayKey())) as keyof typeof s.working_hours;
  const h = s.working_hours[wd];
  const prices = [...det.services].sort((a, b) => a.price - b.price).slice(0, 3).map((x) => `${loc(x.name, lang).toLowerCase()} — ${price(x.price)}`).join(', ');
  const d = at(lang, 'salonInfo', { salon: N(s.name, lang), address: dataAddress(s.address, lang), hours: h ? at(lang, 'salonHours', { from: h.start, to: h.end }) : at(lang, 'salonClosed'), prices });
  return {
    draft: d,
    msg: msg(lang, d, {
      buttons: [
        { label: at(lang, 'btn.route'), action: { t: 'link', href: twoGisRouteUrl(s.city, s.lat, s.lng) } },
        { label: at(lang, 'btn.book'), action: { t: 'navigate', href: `/${s.city}/book?salon_id=${s.id}` }, primary: true },
        contactBtn(lang, s.id),
      ],
      salonId: s.id,
    }),
  };
}

async function photoFlow(image: string, ctx: Ctx, lang: Lang): Promise<Reply> {
  try {
    const r = await api.photoSearch.analyze(image);
    const res = await api.photoSearch.search(ctx.city, r.category, r.tags);
    if (!r.recognized || !res.items.length) { const d = at(lang, 'photoNone'); return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.open'), action: { t: 'navigate', href: `/${ctx.city}/photo-search` } }] }) }; }
    const cards: ChatCard[] = res.items.slice(0, 3).map((x) => ({
      id: x.master.id,
      title: N(x.salon?.name ?? x.master.name, lang),
      sub: `${N(x.master.name, lang)} · ${loc(x.master.role, lang)}`,
      meta: x.district ? D[lang][`district.${x.district}`] : undefined,
      price: `${lang === 'en' ? 'from' : lang === 'kk' ? '' : 'от'} ${price(x.min_price)}`.trim(),
      when: x.nearest_slot ? fmtWhen(x.nearest_slot.starts_at, lang) : undefined,
      rating: x.master.rating,
      match: x.match,
      cover: { theme: r.category, seed: x.salon?.id ?? x.master.id },
      action: x.nearest_slot
        ? { label: at(lang, 'btn.choose'), action: { t: 'pick', ref: { master_id: x.master.id, salon_id: x.salon?.id ?? null, service_id: x.service_id, starts_at: x.nearest_slot.starts_at, city: x.master.city } } }
        : { label: at(lang, 'btn.open'), action: { t: 'navigate', href: `/${x.master.city}/master/${x.master.id}` } },
    }));
    const d = at(lang, 'photoFound', { cat: D[lang][`cat.${r.category}`], tags: r.tags.slice(0, 3).map((t) => TAG_LABEL[t] ? loc(TAG_LABEL[t], lang) : t).join(', ') });
    return { draft: d, msg: msg(lang, d, { cards }) };
  } catch {
    const d = at(lang, 'photoNone');
    return { draft: d, msg: msg(lang, d) };
  }
}

async function contactFlow(lang: Lang, salonId?: string | null): Promise<Reply> {
  if (salonId) {
    const s = (await api.salons.list({})).items.find((x) => x.id === salonId);
    if (s) {
      const d = at(lang, 'contact', { salon: N(s.name, lang), phone: displayPhone(s.phone) });
      return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.call'), action: { t: 'link', href: `tel:${s.phone}` }, primary: true }, { label: at(lang, 'btn.whatsapp'), action: { t: 'link', href: `https://wa.me/${s.phone.replace(/\D/g, '')}` } }], salonId }) };
    }
  }
  const d = at(lang, 'contactGeneral', { phone: '+7 (727) 200-10-00' });
  return { draft: d, msg: msg(lang, d) };
}

const QUICK_SERVICES = (lang: Lang): ChatButton[] => [
  { label: loc({ ru: 'Маникюр', kk: 'Маникюр', en: 'Manicure' }, lang), action: { t: 'send', text: loc({ ru: 'Записаться на маникюр', kk: 'Маникюрге жазылу', en: 'Book a manicure' }, lang) } },
  { label: loc({ ru: 'Стрижка', kk: 'Шаш қию', en: 'Haircut' }, lang), action: { t: 'send', text: loc({ ru: 'Записаться на стрижку', kk: 'Шаш қиюға жазылу', en: 'Book a haircut' }, lang) } },
  { label: loc({ ru: 'Брови', kk: 'Қас', en: 'Brows' }, lang), action: { t: 'send', text: loc({ ru: 'Записаться на брови', kk: 'Қасқа жазылу', en: 'Book brows' }, lang) } },
];

// ----------------------------------------------------------------------------------- мастер

async function masterFlow(p: Parsed, text: string, lang: Lang, image?: string): Promise<Reply> {
  const today = todayKey();
  if (image) {
    const r = await api.photoSearch.analyze(image);
    const tags = r.tags.slice(0, 4).map((t) => (TAG_LABEL[t] ? loc(TAG_LABEL[t], lang) : t));
    const caption = at(lang, 'caption', { tags: tags.slice(0, 2).join(' · ') || D[lang][`cat.${r.category}`] });
    const d = at(lang, 'tagPhoto', { tags: `${D[lang][`cat.${r.category}`]}: ${tags.join(', ')}`, caption: tidy(caption).replace(/\.$/, '') });
    return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.copy'), action: { t: 'copy', text: caption } }] }) };
  }
  const has = (i: string) => p.intents.includes(i as never);
  if (has('review')) {
    const quoted = text.match(/[«"“](.+?)[»"”]/)?.[1] ?? text.split(/[:\n]/).slice(1).join(' ').trim();
    if (!quoted || quoted.length < 6) { const d = at(lang, 'reviewAsk'); return { draft: d, msg: msg(lang, d) }; }
    const negative = /плох|ужас|не понрав|груб|долго ждал|опозд|разочар|жаман|ұнамады|bad|terrible|rude|late|disappoint|awful/i.test(quoted);
    const reply = at(lang, negative ? 'reviewNegative' : 'reviewPositive');
    const d = at(lang, 'reviewReply', { reply });
    return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.copy'), action: { t: 'copy', text: reply } }] }) };
  }
  if (has('remind')) {
    const lapsed = (await api.business.clients()).items.filter((c) => c.is_lapsed);
    if (!lapsed.length) { const d = at(lang, 'remindNone'); return { draft: d, msg: msg(lang, d) }; }
    const d = at(lang, 'remindConfirm', { n: lapsed.length });
    return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.confirm'), action: { t: 'confirmRemind', phones: lapsed.map((c) => c.phone) }, primary: true }] }) };
  }
  if (has('hot')) return hotFlow(lang);
  if (has('empty') || has('freeToday')) {
    // сегодня (по времени Алматы) уже может быть всё занято — тогда смотрим завтра
    let day = p.date ?? today;
    let wins = await api.agent.freeWindows(DEMO_SALON_ID, day);
    if (!wins.length && !p.date) {
      day = addDays(today, 1);
      wins = await api.agent.freeWindows(DEMO_SALON_ID, day);
    }
    if (!wins.length) { const d = at(lang, 'emptyNone'); return { draft: d, msg: msg(lang, d) }; }
    const list = wins.map((w) => `${N(w.master.name, lang).split(' ')[0]} — ${w.starts_at.map((s) => minToHHMM(parseIso(s).minutes)).join(', ')}`).join('; ');
    const dayLabel = fmtWhen(`${day}T00:00:00+05:00`, lang).replace(/\s*(в|at)?\s*00:00$/, '').replace(/,\s*00:00$/, '');
    const d = at(lang, 'empty', { day: dayLabel, list });
    const first = wins[0];
    return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.hot'), action: { t: 'hot', masterId: first.master.id, serviceId: first.service.id, startsAt: first.starts_at[0] }, primary: true }] }) };
  }
  if (has('popular') || has('load') || has('income')) {
    const month = has('popular') || /месяц|month|ай/i.test(text);
    const from = addDays(today, month ? -29 : has('income') && /сегодня|бүгін|today/i.test(text) ? 0 : -6);
    const st = await api.business.stats({ from, to: today });
    if (has('popular')) {
      const list = [...st.top_services].sort((a, b) => b.count - a.count).slice(0, 3).map((x) => `${loc(x.name, lang)} (${x.count})`).join(', ');
      const d = at(lang, 'popular', { list });
      return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.stats'), action: { t: 'navigate', href: '/dashboard/stats' } }] }) };
    }
    if (has('load')) {
      const days = [...st.by_day].sort((a, b) => b.bookings - a.bookings);
      const lbl = (dd: string) => fmtWhen(`${dd}T00:00:00+05:00`, lang).replace(/\s*(в|at)?\s*00:00$/, '').replace(/,\s*00:00$/, '');
      const d = at(lang, 'load', { best: lbl(days[0].date), bn: days[0].bookings, worst: lbl(days[days.length - 1].date), wn: days[days.length - 1].bookings });
      return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.stats'), action: { t: 'navigate', href: '/dashboard/stats' } }] }) };
    }
    const period = from === today ? at(lang, 'period.today') : month ? at(lang, 'period.month') : at(lang, 'period.week');
    const d = at(lang, 'income', { period, revenue: price(st.revenue), n: st.bookings_total, avg: price(st.avg_check) });
    return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.stats'), action: { t: 'navigate', href: '/dashboard/stats' } }] }) };
  }
  if (has('offtopic')) { const d = at(lang, 'mOfftopic'); return { draft: d, msg: msg(lang, d) }; }
  if (has('thanks')) { const d = at(lang, 'thanksReply'); return { draft: d, msg: msg(lang, d) }; }
  const d = at(lang, 'mUnknown');
  return { draft: d, msg: msg(lang, d, { buttons: MASTER_QUICK(lang) }) };
}

async function hotFlow(lang: Lang): Promise<Reply> {
  const today = todayKey();
  for (const day of [today, addDays(today, 1)]) {
    const wins = await api.agent.freeWindows(DEMO_SALON_ID, day);
    if (wins.length) return hotConfirm(lang, wins[0].master.id, wins[0].service.id, wins[0].starts_at[0]);
  }
  const d = at(lang, 'emptyNone');
  return { draft: d, msg: msg(lang, d) };
}

async function hotConfirm(lang: Lang, masterId: string, serviceId: string, startsAt: string): Promise<Reply> {
  const { masters } = await api.business.me();
  const svc = (await api.business.services()).items.find((s) => s.id === serviceId);
  const m = masters.find((x) => x.id === masterId);
  if (!svc || !m) return errorReply(lang, '—');
  const d = at(lang, 'hotConfirm', { service: loc(svc.name, lang), master: m.name, when: fmtWhen(startsAt, lang), old: price(svc.price), new: price(Math.round((svc.price * 0.85) / 100) * 100) });
  return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.confirm'), action: { t: 'confirmHot', masterId, serviceId, startsAt }, primary: true }] }) };
}

export const MASTER_QUICK = (lang: Lang): ChatButton[] => [
  { label: loc({ ru: 'Мой доход за неделю', kk: 'Апталық табысым', en: 'My revenue this week' }, lang), action: { t: 'send', text: loc({ ru: 'Мой доход за неделю', kk: 'Апталық табысым қанша?', en: 'What is my revenue this week?' }, lang) } },
  { label: loc({ ru: 'Где пустые окна?', kk: 'Бос уақыт қайда?', en: 'Where are the gaps?' }, lang), action: { t: 'send', text: loc({ ru: 'Где пустые окна?', kk: 'Бос уақыттар қайда?', en: 'Where are the empty slots?' }, lang) } },
  { label: loc({ ru: 'Сделать горящее окно', kk: 'Жанып тұрған уақыт', en: 'Post a last-minute slot' }, lang), action: { t: 'send', text: loc({ ru: 'Сделать горящее окно со скидкой', kk: 'Жеңілдікпен жанып тұрған уақыт қою', en: 'Post a last-minute slot with a discount' }, lang) } },
];

// ----------------------------------------------------------------------------------- общее

function msg(lang: Lang, text: string, extra: Partial<ChatMsg> = {}): ChatMsg {
  return { id: uid(), from: 'agent', text: tidy(text), lang, ...extra };
}
function errorReply(lang: Lang, detail: string): Reply {
  const d = at(lang, 'error', { detail });
  return { draft: d, msg: msg(lang, d) };
}

let lastText = '';

/** Ответ на сообщение пользователя */
export async function respondText(text: string, ctx: Ctx, image?: string): Promise<Reply> {
  lastText = text;
  const lang = text.trim() ? detectLang(text, ctx.lang) : ctx.lang;
  const p = parse(text);
  const greet = ctx.first ? at(lang, ctx.role === 'master' ? 'mGreet' : 'greet') + ' ' : '';
  const wrap = (r: Reply): Reply => (greet ? { ...r, draft: greet + r.draft, msg: { ...r.msg, text: tidy(greet + r.msg.text) } } : r);
  const has = (i: string) => p.intents.includes(i as never);

  if (has('card')) { const d = at(lang, 'noCard'); return wrap({ draft: d, msg: msg(lang, d) }); }
  if (ctx.role === 'master') return wrap(await masterFlow(p, text, lang, image));
  if (image) return wrap(await photoFlow(image, ctx, lang));
  if (has('health')) {
    const d = at(lang, 'health');
    return wrap({ draft: d, msg: msg(lang, d, { buttons: [{ label: loc({ ru: 'Консультация косметолога', kk: 'Косметолог кеңесі', en: 'Cosmetologist consultation' }, lang), action: { t: 'send', text: loc({ ru: 'Записаться к косметологу', kk: 'Косметологқа жазылу', en: 'Book a cosmetologist' }, lang) } }] }) });
  }
  if (has('rude')) { const d = at(lang, 'rude'); return wrap({ draft: d, msg: msg(lang, d, { buttons: [contactBtn(lang)] }) }); }
  if (has('human')) return wrap(await contactFlow(lang, ctx.pageSalonId));
  if (has('reschedule')) return wrap(await reschedFlow(lang));
  if (has('cancel')) return wrap(await cancelFlow(lang));
  if (has('event') && !p.service) return wrap(await eventFlow(p, ctx, lang));
  if (has('photo')) { const d = at(lang, 'photoAsk'); return wrap({ draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.attach'), action: { t: 'attach' }, primary: true }] }) }); }
  if (has('address') || has('hours') || (has('prices') && !p.service)) return wrap(await salonInfo(p, text, ctx, lang));
  if (has('book') || p.service) return wrap(await bookFlow(p, ctx, lang));
  if (has('freeToday')) return wrap(await freeTodayFlow(ctx, lang));
  if (has('offtopic')) { const d = at(lang, 'offtopic'); return wrap({ draft: d, msg: msg(lang, d) }); }
  if (has('thanks')) { const d = at(lang, 'thanksReply') + ' ' + at(lang, 'thanks'); return wrap({ draft: d, msg: msg(lang, d) }); }
  if (has('greet')) { const d = ctx.first ? '' : at(lang, 'greet'); return wrap({ draft: d || at(lang, 'unknown'), msg: msg(lang, d || at(lang, 'unknown')) }); }
  // не понял — один уточняющий вопрос
  const d = at(lang, 'unknown');
  return wrap({ draft: d, msg: msg(lang, d, { buttons: QUICK_SERVICES(lang) }) });
}

/** Нажатие кнопки или карточки */
export async function respondAction(a: ChatAction, ctx: Ctx): Promise<Reply | null> {
  const lang = ctx.lang;
  switch (a.t) {
    case 'pick':
      return pickFlow(a.ref, lang);
    case 'confirmBook': {
      const svc = (await api.services.list({ salon_id: a.ref.salon_id ?? undefined, master_id: a.ref.salon_id ? undefined : a.ref.master_id })).items.find((s) => s.id === a.ref.service_id);
      const d = at(lang, 'bookGo', { prepay: svc && svc.prepay_amount > 0 ? at(lang, 'bookGoPrepay') : '' }) + ' ' + at(lang, 'thanks');
      return { draft: d, msg: msg(lang, d), navigate: bookHref(a.ref) };
    }
    case 'reschedPick':
      return reschedFlow(lang, a.bookingId);
    case 'reschedSlot': {
      const b = (await myUpcoming()).find((x) => x.id === a.bookingId);
      if (!b) return reschedFlow(lang);
      const d = at(lang, 'reschedConfirm', { service: loc(b.service.name, lang), when: fmtWhen(a.startsAt, lang) });
      return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.confirm'), action: { t: 'confirmResched', bookingId: a.bookingId, startsAt: a.startsAt }, primary: true }, { label: at(lang, 'btn.change'), action: { t: 'reschedPick', bookingId: a.bookingId } }] }) };
    }
    case 'confirmResched':
      try {
        const b = await api.bookings.reschedule(a.bookingId, a.startsAt);
        const d = at(lang, 'reschedDone', { when: fmtWhen(b.starts_at, lang) });
        return { draft: d, msg: msg(lang, d, { buttons: [{ label: at(lang, 'btn.open'), action: { t: 'navigate', href: '/me' } }] }) };
      } catch (e) {
        return errorReply(lang, toApiError(e).detail);
      }
    case 'cancelPick':
      return cancelFlow(lang, a.bookingId);
    case 'confirmCancel':
      try {
        const before = (await myUpcoming()).find((x) => x.id === a.bookingId);
        const r = await api.bookings.cancel(a.bookingId);
        const d = at(lang, before?.payment_status !== 'paid' ? 'cancelDoneFree' : r.deposit_refunded ? 'cancelDoneRefund' : 'cancelDoneKept');
        return { draft: d, msg: msg(lang, d) };
      } catch (e) {
        return errorReply(lang, toApiError(e).detail);
      }
    case 'contact':
      return contactFlow(lang, a.salonId ?? ctx.pageSalonId);
    case 'hot':
      return hotConfirm(lang, a.masterId, a.serviceId, a.startsAt);
    case 'confirmHot': {
      const svc = (await api.business.services()).items.find((s) => s.id === a.serviceId);
      const pct = a.pct ?? 15;
      await api.business.postHotSlot({ master_id: a.masterId, service_id: a.serviceId, starts_at: a.startsAt, discount_pct: pct, price: Math.round(((svc?.price ?? 0) * (100 - pct)) / 100 / 100) * 100 });
      const d = at(lang, 'hotDone', { when: fmtWhen(a.startsAt, lang), pct });
      return { draft: d, msg: msg(lang, d) };
    }
    case 'remind':
      return masterFlow(parse('напомнить'), 'напомнить', lang);
    case 'confirmRemind': {
      const r = await api.business.remindLapsed(a.phones);
      const d = at(lang, 'remindDone', { n: r.queued });
      return { draft: d, msg: msg(lang, d) };
    }
    default:
      return null;
  }
}

/** Данные для Claude: только найденные факты, без лишнего */
export function factsFor(r: Reply): string {
  const cards = r.msg.cards?.map((c) => `- ${c.title}: ${c.sub}${c.when ? `, ${c.when}` : ''}${c.price ? `, ${c.price}` : ''}${c.match ? `, ${c.match}%` : ''}`).join('\n');
  const buttons = r.msg.buttons?.map((b) => `[${b.label}]`).join(' ');
  return [cards && `CARDS:\n${cards}`, buttons && `BUTTONS: ${buttons}`].filter(Boolean).join('\n');
}

export { formatNumber };

// ----------------------------------------------------------------------------------- ответ серверного помощника

function serverCard(o: ServerOption, city: City, lang: Lang): ChatCard {
  const ref: CardRef = { master_id: o.master_id, salon_id: o.salon_id, service_id: o.service_id, starts_at: o.starts_at, city };
  return {
    id: `${o.master_id}-${o.starts_at}`,
    title: N(o.salon ?? o.master, lang),
    sub: `${loc(o.service, lang)} · ${N(o.master, lang)}`,
    meta: o.district ? D[lang][`district.${o.district}`] : undefined,
    price: price(o.price),
    when: fmtWhen(o.starts_at, lang),
    rating: o.rating,
    cover: { theme: o.category as Category, seed: o.salon_id ?? o.master_id },
    action: { label: at(lang, 'btn.choose'), action: { t: 'pick', ref } },
  };
}

/**
 * Ответ Claude с сервера → сообщение чата. Текст уже написан моделью по правилам (без polish);
 * карточки — найденные сервером окна, кнопка «Подтвердить» — обычное действие сайта с правами пользователя.
 * null — ответ пустой или отказ: тогда отвечает сценарий сайта.
 */
export function fromServer(r: ServerReply, ctx: Ctx, lang: Lang): Reply | null {
  if (r.refused || !r.text.trim()) return null;
  const p = r.proposal;
  // предложен конкретный вариант — показываем только его, чтобы было ясно, что подтверждается
  const cards = p?.kind === 'booking' ? [{ ...serverCard(p, ctx.city, lang), action: undefined }] : r.options.map((o) => serverCard(o, ctx.city, lang));
  const buttons: ChatButton[] = [];
  const confirm = (action: ChatAction) => buttons.push({ label: at(lang, 'btn.confirm'), action, primary: true });
  if (p?.kind === 'booking') {
    confirm({ t: 'confirmBook', ref: { master_id: p.master_id, salon_id: p.salon_id, service_id: p.service_id, starts_at: p.starts_at, city: ctx.city } });
    buttons.push({ label: at(lang, 'btn.change'), action: { t: 'send', text: loc({ ru: 'Другое время', kk: 'Басқа уақыт', en: 'Another time' }, lang) } });
  } else if (p?.kind === 'reschedule') confirm({ t: 'confirmResched', bookingId: p.booking_id, startsAt: p.new_starts_at });
  else if (p?.kind === 'cancel') confirm({ t: 'confirmCancel', bookingId: p.booking_id });
  else if (p?.kind === 'hot_slot') confirm({ t: 'confirmHot', masterId: p.master_id, serviceId: p.service_id, startsAt: p.starts_at, pct: p.discount_pct });
  else if (p?.kind === 'remind') confirm({ t: 'confirmRemind', phones: p.phones });
  const salonIds = [...new Set(r.options.map((o) => o.salon_id).filter((x): x is string => !!x))];
  const text = tidy(r.text);
  return { draft: text, msg: msg(lang, text, { cards: cards.length ? cards : undefined, buttons: buttons.length ? buttons : undefined, salonIds, salonId: r.options[0]?.salon_id ?? null }) };
}
