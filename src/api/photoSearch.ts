import type { City, Master, NailTag, NailTagGroup, NearestSlot, Paginated, Photo, Salon } from '@/types';
import { NAIL_GROUP_OF, lookTags } from '@/data/nails';
import { serviceTemplateCode } from '@/data/services';
import { analyzeNailPhoto, type VisionResult } from '@/lib/nailVision';
import { db } from './db';
import { delay, fail } from './client';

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
  nearest_slot: NearestSlot | null;
}

const WEIGHT: Record<NailTagGroup, number> = { design: 0.4, length: 0.2, shape: 0.2, technique: 0.2 };

/** Доля признаков запроса, которые есть в наборе, с весами групп */
function cover(query: NailTag[], have: Set<NailTag>): number {
  let sum = 0, total = 0;
  for (const g of Object.keys(WEIGHT) as NailTagGroup[]) {
    const q = query.filter((t) => NAIL_GROUP_OF[t] === g);
    if (!q.length) continue;
    total += WEIGHT[g];
    sum += (WEIGHT[g] * q.filter((t) => have.has(t)).length) / q.length;
  }
  return total ? sum / total : 0;
}

/** Какую услугу предложить под признаки */
function serviceCodeFor(tags: NailTag[]): string[] {
  if (tags.includes('extreme') || tags.includes('3d')) return ['nails_extreme', 'nails_xlong', 'nails_design', 'nails_ext'];
  if (tags.includes('xlong')) return ['nails_xlong', 'nails_ext', 'nails_design'];
  if (tags.includes('extension') || tags.includes('acrylic') || tags.includes('long')) return ['nails_ext', 'nails_xlong', 'nails_design'];
  if (tags.includes('rhinestones') || tags.includes('art') || tags.includes('french')) return ['nails_design', 'nails_gel'];
  return ['nails_gel', 'nails_design', 'nails_basic'];
}

export const photoSearch = {
  /**
   * POST /photo-search/analyze { image } — признаки маникюра на фото.
   * В демо распознавание имитируется по статистике пикселей (lib/nailVision.ts).
   */
  async analyze(image: string): Promise<VisionResult> {
    try {
      return delay(await analyzeNailPhoto(image), 1400);
    } catch {
      return fail(422, 'Не удалось открыть фото');
    }
  },

  /** GET /photo-search?city=&tags=a,b — мастера маникюра по признакам; экстрим-студии первыми на экстрим-теги */
  async search(city: City, tags: NailTag[]): Promise<Paginated<PhotoMatch>> {
    if (!tags.length) return delay({ items: [], total: 0 });
    const salons = db.salons();
    const services = db.services().filter((s) => s.is_active && s.category === 'nails');
    const wantsExtreme = tags.includes('extreme');
    const items: PhotoMatch[] = [];
    for (const m of db.masters()) {
      if (m.city !== city || !m.nail_tags.length) continue;
      const own = services.filter((s) => s.master_ids.includes(m.id));
      if (!own.length) continue;
      const spec = cover(tags, new Set(m.nail_tags));
      const ranked = m.portfolio
        .filter((p) => p.nail)
        .map((p) => ({ p, s: cover(tags, new Set(lookTags(p.nail!))) }))
        .sort((a, b) => b.s - a.s);
      const top = ranked.slice(0, 3);
      const works = top.length ? top.reduce((a, x) => a + x.s, 0) / top.length : 0;
      let score = 0.55 * spec + 0.45 * works;
      const extremeMaster = m.nail_tags.includes('extreme');
      if (wantsExtreme) score = extremeMaster ? Math.min(1, score + 0.15) : score * 0.55;
      if (score < 0.2) continue;
      const codes = serviceCodeFor(tags);
      const svc = codes.map((c) => own.find((s) => serviceTemplateCode(s.id) === c)).find(Boolean) ?? [...own].sort((a, b) => a.price - b.price)[0];
      items.push({
        master: m,
        salon: m.salon_id ? salons.find((s) => s.id === m.salon_id) ?? null : null,
        match: Math.min(99, Math.round(40 + 59 * score)),
        works: top.map((x) => x.p),
        service_id: svc.id,
        min_price: svc.price,
        nearest_slot: db.nearestSlot([m], 'nails'),
      });
    }
    items.sort((a, b) => b.match - a.match || b.master.rating - a.master.rating);
    const out = items.slice(0, 8);
    return delay({ items: out, total: out.length }, 300);
  },
};
