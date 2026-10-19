import type { Category, District, ProviderKind, SearchFilters, SortKey } from '@/types';
import { DISTRICTS } from '@/data/districts';
import { CATEGORIES } from '@/data/categories';

/** Фильтры каталога и карты ⇄ query-строка URL. Имена параметров совпадают с API (GET /search). */
const CATS: Category[] = CATEGORIES.map((c) => c.id);
const DISTS: District[] = DISTRICTS.map((d) => d.id);
const SORTS: SortKey[] = ['rating', 'price_asc', 'price_desc', 'nearest_slot', 'reviews'];

export type UiFilters = Pick<SearchFilters, 'q' | 'category' | 'district' | 'price_min' | 'price_max' | 'rating_min' | 'available_today' | 'date' | 'kind' | 'sort'>;

export function parseFilters(sp: URLSearchParams): UiFilters {
  const f: UiFilters = {};
  const q = sp.get('q');
  if (q) f.q = q;
  const c = sp.get('category') as Category | null;
  if (c && CATS.includes(c)) f.category = c;
  const d = sp.get('district') as District | null;
  if (d && DISTS.includes(d)) f.district = d;
  const pmin = Number(sp.get('price_min'));
  if (pmin > 0) f.price_min = pmin;
  const pmax = Number(sp.get('price_max'));
  if (pmax > 0) f.price_max = pmax;
  const r = Number(sp.get('rating_min'));
  if (r > 0 && r <= 5) f.rating_min = r;
  if (sp.get('available_today') === '1') f.available_today = true;
  const date = sp.get('date');
  if (date && (/^\d{4}-\d{2}-\d{2}$/.test(date) || date === 'weekend')) f.date = date;
  const k = sp.get('kind') as ProviderKind | null;
  if (k === 'salon' || k === 'private') f.kind = k;
  const s = sp.get('sort') as SortKey | null;
  if (s && SORTS.includes(s)) f.sort = s;
  return f;
}

export function toSearchParams(f: UiFilters): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.q) sp.set('q', f.q);
  if (f.category) sp.set('category', f.category);
  if (f.district) sp.set('district', f.district);
  if (f.price_min) sp.set('price_min', String(f.price_min));
  if (f.price_max) sp.set('price_max', String(f.price_max));
  if (f.rating_min) sp.set('rating_min', String(f.rating_min));
  if (f.available_today) sp.set('available_today', '1');
  if (f.date) sp.set('date', f.date);
  if (f.kind) sp.set('kind', f.kind);
  if (f.sort) sp.set('sort', f.sort);
  return sp;
}

export function filtersQuery(f: UiFilters): string {
  const s = toSearchParams(f).toString();
  return s ? `?${s}` : '';
}

/** Сколько фильтров активно (без поиска и сортировки) */
export function activeCount(f: UiFilters): number {
  return [f.category, f.district, f.price_min || f.price_max, f.rating_min, f.available_today, f.date, f.kind].filter(Boolean).length;
}

/** Диапазоны цены в фильтре (по цене «от», ₸) */
export const PRICE_RANGES: Array<{ id: string; min?: number; max?: number }> = [
  { id: 'lt5', max: 5000 },
  { id: '5to10', min: 5000, max: 10000 },
  { id: 'gt10', min: 10000 },
];
