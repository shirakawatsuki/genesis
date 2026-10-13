import type { Service } from '@/types';
import { uuid } from './ids';
import { SALON_IDS, SALONS_SEED } from './salons';
import { TEMPLATE_BY_CODE } from './serviceTemplates';
import { MASTER_SEEDS } from './masters.seed';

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
};

const PRICE_FACTOR = { 1: 0.8, 2: 1, 3: 1.35 } as const;
const round500 = (n: number) => Math.round(n / 500) * 500;

export function masterIdByKey(key: string): string {
  const i = MASTER_SEEDS.findIndex((m) => m.key === key);
  return uuid('b', i + 1);
}

function prepayFor(price: number, level: 1 | 2 | 3): number {
  const threshold = level === 3 ? 10000 : 8000;
  if (price < threshold) return 0;
  return Math.max(2000, round500(price * 0.2));
}

function build(): Service[] {
  const out: Service[] = [];
  let n = 0;
  const salonLevels = Object.fromEntries(SALONS_SEED.map((x) => [x.id, x.price_level])) as Record<string, 1 | 2 | 3>;

  for (const [salonKey, codes] of Object.entries(SALON_MENU) as Array<[keyof typeof SALON_IDS, string[]]>) {
    const level = salonLevels[SALON_IDS[salonKey]];
    for (const code of codes) {
      const tpl = TEMPLATE_BY_CODE[code];
      const price = round500(tpl.price * PRICE_FACTOR[level]);
      const masters = MASTER_SEEDS.filter((m) => m.salon === salonKey && m.services.includes(code)).map((m) => masterIdByKey(m.key));
      out.push({
        id: uuid('c', ++n),
        salon_id: SALON_IDS[salonKey],
        category: tpl.category,
        name: tpl.name,
        description: tpl.description,
        duration_min: tpl.duration_min,
        price,
        prepay_amount: prepayFor(price, level),
        master_ids: masters,
        is_active: true,
      });
    }
  }

  for (const m of MASTER_SEEDS.filter((x) => x.salon === null)) {
    const level = m.place!.price_level;
    for (const code of m.services) {
      const tpl = TEMPLATE_BY_CODE[code];
      const price = round500(tpl.price * PRICE_FACTOR[level]);
      out.push({
        id: uuid('c', ++n),
        salon_id: null,
        category: tpl.category,
        name: tpl.name,
        description: tpl.description,
        duration_min: tpl.duration_min,
        price,
        prepay_amount: prepayFor(price, level),
        master_ids: [masterIdByKey(m.key)],
        is_active: true,
      });
    }
  }
  return out;
}

export const SERVICES: Service[] = build();
