import type { Category, City, District, Master, NearestSlot, Paginated, Photo, Salon } from '@/types';
import { PHOTO_GROUPS, SERVICE_TAGS, TAG_CATEGORY, TAG_GROUP } from '@/data/photoTags';
import { serviceTemplateCode } from '@/data/services';
import { analyzePhoto, type VisionResult } from '@/lib/photoVision';
import { todayKey } from '@/lib/dates';
import { db } from './db';
import { delay, fail } from './client';

export type PhotoSort = 'match' | 'near' | 'cheap' | 'today';

export interface PhotoMatch {
  master: Master;
  salon: Salon | null;
  /** 0–100 */
  match: number;
  /** 3 самые похожие работы из портфолио */
  works: Photo[];
  /** подходящая услуга и её цена «от» */
  service_id: string;
  min_price: number;
  district: District | null;
  lat: number;
  lng: number;
  /** км от точки near, если передана */
  distance_km: number | null;
  nearest_slot: NearestSlot | null;
}

const groupOf = (t: string) => TAG_GROUP[t] ?? `nails.${t}`;
const catOf = (t: string): Category => TAG_CATEGORY[t] ?? 'nails';

/** Доля признаков запроса, которые есть в наборе; группы весят одинаково (у ногтей дизайн — вдвое больше) */
function cover(query: string[], have: Set<string>): number {
  const groups = new Map<string, string[]>();
  for (const t of query) groups.set(groupOf(t), [...(groups.get(groupOf(t)) ?? []), t]);
  let sum = 0;
  let total = 0;
  for (const [g, q] of groups) {
    const w = g === 'nails.design' ? 2 : 1;
    total += w;
    sum += (w * q.filter((t) => have.has(t)).length) / q.length;
  }
  return total ? sum / total : 0;
}

function haversineKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Ногти: какую услугу предложить под признаки */
function nailCodes(tags: string[]): string[] {
  if (tags.includes('pedicure')) return ['nails_pedi'];
  if (tags.includes('extreme') || tags.includes('3d')) return ['nails_extreme', 'nails_xlong', 'nails_design', 'nails_ext'];
  if (tags.includes('xlong')) return ['nails_xlong', 'nails_ext', 'nails_design'];
  if (tags.includes('extension') || tags.includes('acrylic') || tags.includes('long')) return ['nails_ext', 'nails_xlong', 'nails_design'];
  if (tags.includes('rhinestones') || tags.includes('art') || tags.includes('french')) return ['nails_design', 'nails_gel'];
  return ['nails_gel', 'nails_design', 'nails_basic'];
}

export const photoSearch = {
  /**
   * POST /photo-search/analyze { image, category? } — категория и признаки работы на фото.
   * В демо распознавание имитируется по статистике пикселей (lib/photoVision.ts); в полной версии — ИИ.
   */
  async analyze(image: string, category?: Category): Promise<VisionResult> {
    try {
      return delay(await analyzePhoto(image, category), 1400);
    } catch {
      return fail(422, 'Не удалось открыть фото');
    }
  },

  /**
   * GET /photo-search?city=&category=&tags=a,b&sort=&near_lat=&near_lng=
   * Мастера и салоны с похожей специализацией и работами. Узкие специалисты — выше:
   * для реализма первыми идут мастера по реализму, для свадебной причёски — по праздничным укладкам.
   */
  async search(city: City, category: Category, tags: string[], sort: PhotoSort = 'match', near?: [number, number]): Promise<Paginated<PhotoMatch>> {
    const q = tags.filter((t) => catOf(t) === category);
    if (!q.length) return delay({ items: [], total: 0 });
    const salons = db.salons();
    const services = db.services().filter((s) => s.is_active && s.category === category);
    const wantsExtreme = q.includes('extreme');
    const today = todayKey();
    const items: PhotoMatch[] = [];
    for (const m of db.masters()) {
      if (m.city !== city || !m.categories.includes(category)) continue;
      const own = services.filter((s) => s.master_ids.includes(m.id));
      if (!own.length) continue;
      const spec = m.spec_tags.filter((t) => catOf(t) === category);
      if (!spec.length) continue;
      const set = new Set(spec);
      const recall = cover(q, set);
      // «узость»: какая доля специализации мастера в этой категории попала в запрос
      const precision = q.filter((t) => set.has(t)).length / spec.length;
      const ranked = m.portfolio
        .filter((p) => p.tags?.some((t) => catOf(t) === category))
        .map((p) => ({ p, s: cover(q, new Set(p.tags)) }))
        .sort((a, b) => b.s - a.s);
      const top = ranked.slice(0, 3);
      const works = top.length ? top.reduce((a, x) => a + x.s, 0) / top.length : 0;
      let score = 0.5 * recall + 0.2 * precision + 0.3 * works;
      if (category === 'nails' && wantsExtreme) score = m.nail_tags.includes('extreme') ? Math.min(1, score + 0.15) : score * 0.55;
      if (recall === 0 || score < 0.2) continue;
      // услуга под запрос: у ногтей — по признакам, иначе — где больше совпадающих тегов
      const pick =
        category === 'nails'
          ? nailCodes(q).map((c) => own.find((s) => serviceTemplateCode(s.id) === c)).find(Boolean)
          : [...own].sort((a, b) => {
              const hit = (x: typeof a) => (SERVICE_TAGS[serviceTemplateCode(x.id) ?? ''] ?? []).filter((t) => q.includes(t)).length;
              return hit(b) - hit(a) || a.price - b.price;
            })[0];
      const svc = pick ?? [...own].sort((a, b) => a.price - b.price)[0];
      const salon = m.salon_id ? salons.find((s) => s.id === m.salon_id) ?? null : null;
      const lat = m.lat ?? salon?.lat ?? 0;
      const lng = m.lng ?? salon?.lng ?? 0;
      items.push({
        master: m,
        salon,
        match: Math.min(99, Math.round(40 + 59 * score)),
        works: top.map((x) => x.p),
        service_id: svc.id,
        min_price: svc.price,
        district: m.district ?? salon?.district ?? null,
        lat,
        lng,
        distance_km: near ? Math.round(haversineKm(near, [lat, lng]) * 10) / 10 : null,
        nearest_slot: db.nearestSlot([m], category),
      });
    }
    const byMatch = (a: PhotoMatch, b: PhotoMatch) => b.match - a.match || b.master.rating - a.master.rating;
    if (sort === 'near') items.sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999) || byMatch(a, b));
    else if (sort === 'cheap') items.sort((a, b) => a.min_price - b.min_price || byMatch(a, b));
    else if (sort === 'today') {
      const isToday = (x: PhotoMatch) => (x.nearest_slot?.starts_at.startsWith(today) ? 0 : 1);
      items.sort((a, b) => isToday(a) - isToday(b) || byMatch(a, b));
    } else items.sort(byMatch);
    const out = items.slice(0, 10);
    return delay({ items: out, total: out.length }, 300);
  },

  /** Группы тегов категории — для редактора признаков */
  groups: (c: Category) => PHOTO_GROUPS[c],
};
