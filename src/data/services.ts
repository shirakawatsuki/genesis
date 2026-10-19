import type { Service } from '@/types';
import { uuid } from './ids';
import { SALON_IDS, SALONS_SEED } from './salons';
import { TEMPLATE_BY_CODE } from './serviceTemplates';
import { MASTER_SEEDS } from './masters.seed';
import { seedPrepayPolicy } from './prepay';
import { prepayAmount } from '@/lib/prepay';

/** Прайс каждого салона (3–8 услуг). У частного мастера прайс = его собственные услуги. */
export const SALON_MENU: Record<keyof typeof SALON_IDS, string[]> = {
  lumiere: ['hair_cut', 'hair_color', 'hair_balayage', 'hair_style', 'makeup_evening', 'makeup_wedding', 'face_clean', 'face_massage'],
  saya: ['nails_gel', 'nails_basic', 'nails_pedi', 'nails_design', 'brows_shape', 'brows_lami', 'lash_lami', 'makeup_day'],
  tulpar: ['barber_cut', 'barber_combo', 'barber_beard', 'barber_kids', 'barber_shave'],
  garden: ['nails_gel', 'nails_basic', 'nails_pedi', 'nails_ext'],
  velvet: ['brows_shape', 'brows_lami', 'lash_lami', 'lash_ext', 'makeup_day'],
  akzhelken: ['face_clean', 'face_massage', 'face_peel', 'epil_legs_low', 'epil_legs_full', 'epil_arm', 'epil_bikini'],
  grace: ['hair_cut', 'hair_color', 'hair_balayage', 'hair_style', 'hair_care'],
  mono: ['nails_gel', 'nails_design', 'nails_basic', 'lash_ext', 'lash_lami', 'brows_shape'],
  saule: ['hair_cut', 'hair_color', 'hair_style', 'nails_gel', 'nails_pedi', 'nails_basic', 'epil_legs_low', 'epil_bikini'],
  orchid: ['hair_color', 'hair_balayage', 'hair_evening', 'hair_cut', 'makeup_evening', 'makeup_wedding', 'face_clean', 'face_peel'],
  fade: ['barber_cut', 'barber_combo', 'barber_kids', 'barber_beard'],
  // Астана
  steppe: ['hair_cut', 'hair_color', 'hair_balayage', 'hair_style', 'makeup_evening', 'makeup_wedding', 'face_clean', 'face_massage'],
  nurnails: ['nails_gel', 'nails_basic', 'nails_pedi', 'nails_ext'],
  qyran: ['barber_cut', 'barber_combo', 'barber_beard', 'barber_kids', 'barber_shave'],
  aqqu: ['brows_shape', 'brows_lami', 'lash_lami', 'lash_ext', 'makeup_day'],
  esilhair: ['hair_cut', 'hair_color', 'hair_balayage', 'hair_style', 'hair_care'],
  tumar: ['face_clean', 'face_massage', 'face_peel', 'epil_legs_low', 'epil_legs_full', 'epil_arm', 'epil_bikini'],
  mint: ['nails_gel', 'nails_design', 'nails_basic', 'lash_ext', 'lash_lami', 'brows_shape'],
  northfade: ['barber_cut', 'barber_combo', 'barber_kids', 'barber_beard'],
  aru: ['hair_cut', 'hair_color', 'hair_style', 'nails_gel', 'nails_pedi', 'nails_basic', 'epil_legs_low', 'epil_bikini'],
  // Тату-студии
  inksteppe: ['tattoo_consult', 'tattoo_mini', 'tattoo_session', 'tattoo_coverup', 'tattoo_fix', 'pierce_lobe', 'pierce_cartilage', 'pierce_nose'],
  blacktulip: ['tattoo_consult', 'tattoo_session', 'tattoo_coverup', 'tattoo_fix'],
  fineline: ['tattoo_consult', 'tattoo_mini', 'tattoo_session', 'tattoo_fix'],
  oldbay: ['tattoo_consult', 'tattoo_mini', 'tattoo_session', 'tattoo_fix'],
  nomadink: ['tattoo_consult', 'tattoo_mini', 'tattoo_session', 'tattoo_coverup', 'tattoo_fix', 'pierce_lobe', 'pierce_cartilage', 'pierce_navel'],
  linedot: ['tattoo_consult', 'tattoo_mini', 'tattoo_session', 'tattoo_coverup', 'tattoo_fix'],
  steelcrow: ['tattoo_consult', 'tattoo_mini', 'tattoo_session', 'tattoo_coverup', 'tattoo_fix'],
  // Экстрим и сложный маникюр — id услуг с 901, чтобы не сдвигать id уже существующих
  clawcouture: ['nails_extreme', 'nails_xlong', 'nails_ext', 'nails_design'],
  blinglab: ['nails_extreme', 'nails_xlong', 'nails_ext', 'nails_design', 'nails_gel'],
  nailriot: ['nails_extreme', 'nails_xlong', 'nails_ext', 'nails_design', 'nails_gel'],
};
const LATE_SALONS = new Set<string>(['clawcouture', 'blinglab', 'nailriot']);

/** Тату и пирсинг: запись только с депозитом, есть шаг «Референс» */
const REFERENCE_CATEGORIES = new Set(['tattoo', 'piercing']);

const PRICE_FACTOR = { 1: 0.8, 2: 1, 3: 1.35 } as const;
const round500 = (n: number) => Math.round(n / 500) * 500;

export function masterIdByKey(key: string): string {
  const i = MASTER_SEEDS.findIndex((m) => m.key === key);
  return uuid('b', i + 1);
}

/** Правило предоплаты исполнителя услуги (seed) */
function seedPolicyFor(salonId: string | null, masterIds: string[]) {
  if (salonId) return SALONS_SEED.find((x) => x.id === salonId)!.prepay_policy;
  const seed = MASTER_SEEDS.find((m) => masterIdByKey(m.key) === masterIds[0]);
  return seed?.place ? seedPrepayPolicy(seed.place.price_level, seed.categories.some((c) => REFERENCE_CATEGORIES.has(c))) : null;
}

function build(): Service[] {
  const out: Service[] = [];
  let n = 0;
  const salonLevels = Object.fromEntries(SALONS_SEED.map((x) => [x.id, x.price_level])) as Record<string, 1 | 2 | 3>;

  for (const [salonKey, codes] of Object.entries(SALON_MENU) as Array<[keyof typeof SALON_IDS, string[]]>) {
    if (LATE_SALONS.has(salonKey)) continue;
    const level = salonLevels[SALON_IDS[salonKey]];
    for (const code of codes) {
      const tpl = TEMPLATE_BY_CODE[code];
      const price = round500(tpl.price * PRICE_FACTOR[level]);
      const masters = MASTER_SEEDS.filter((m) => m.salon === salonKey && m.services.includes(code)).map((m) => masterIdByKey(m.key));
      out.push(make(++n, SALON_IDS[salonKey], tpl, price, level, masters));
    }
  }

  for (const m of MASTER_SEEDS.filter((x) => x.salon === null)) {
    const level = m.place!.price_level;
    for (const code of m.services) {
      const tpl = TEMPLATE_BY_CODE[code];
      const price = round500(tpl.price * PRICE_FACTOR[level]);
      out.push(make(++n, null, tpl, price, level, [masterIdByKey(m.key)]));
    }
  }
  n = 900;
  for (const salonKey of LATE_SALONS) {
    const id = SALON_IDS[salonKey as keyof typeof SALON_IDS];
    const level = salonLevels[id];
    for (const code of SALON_MENU[salonKey as keyof typeof SALON_IDS]) {
      const tpl = TEMPLATE_BY_CODE[code];
      const price = round500(tpl.price * PRICE_FACTOR[level]);
      const masters = MASTER_SEEDS.filter((m) => m.salon === salonKey && m.services.includes(code)).map((m) => masterIdByKey(m.key));
      out.push(make(++n, id, tpl, price, level, masters));
    }
  }
  // консультация — услуга того же исполнителя с нужным кодом
  for (const svc of out) {
    const code = CODE_BY_ID.get(svc.id)!;
    const consult = TEMPLATE_BY_CODE[code].consultation;
    if (!consult) continue;
    const target = out.find((x) => x.salon_id === svc.salon_id && CODE_BY_ID.get(x.id) === consult && x.master_ids.some((m) => svc.master_ids.includes(m)));
    svc.consultation_service_id = target?.id ?? null;
    svc.requires_consultation = !!target;
  }
  return out;
}

const CODE_BY_ID = new Map<string, string>();
/** Код шаблона услуги (nails_gel, nails_extreme …) — для подбора услуги в поиске по фото */
export const serviceTemplateCode = (serviceId: string): string | undefined => CODE_BY_ID.get(serviceId);

function make(n: number, salonId: string | null, tpl: (typeof TEMPLATE_BY_CODE)[string], price: number, _level: 1 | 2 | 3, masterIds: string[]): Service {
  const id = uuid('c', n);
  CODE_BY_ID.set(id, tpl.code);
  const total = tpl.price_unit === 'hour' ? price * Math.round(tpl.duration_min / 60) : price;
  return {
    id,
    salon_id: salonId,
    category: tpl.category,
    name: tpl.name,
    description: tpl.description,
    duration_min: tpl.duration_min,
    price,
    prepay_amount: prepayAmount(seedPolicyFor(salonId, masterIds), total, REFERENCE_CATEGORIES.has(tpl.category)),
    price_unit: tpl.price_unit ?? 'service',
    requires_consultation: false,
    consultation_service_id: null,
    min_age: tpl.min_age ?? null,
    minor_with_parent: !!tpl.minor_with_parent,
    needs_reference: REFERENCE_CATEGORIES.has(tpl.category),
    master_ids: masterIds,
    is_active: true,
  };
}

/** Код шаблона услуги по её id (для моков) */
export const serviceCode = (id: string) => CODE_BY_ID.get(id);

export const SERVICES: Service[] = build();
