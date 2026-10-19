import type { Category, City, Master, Paginated, Salon, SearchFilters, SearchItem } from '@/types';
import { PRIVATE_PRICE_LEVEL } from '@/data';
import { db } from './db';
import { delay } from './client';
import { addDays, todayKey, weekdayOf } from '@/lib/dates';
import { allLangs, localize } from '@/lib/locale';

function haversineKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function buildItems(city: City, category?: Category): SearchItem[] {
  const masters = db.masters().filter((m) => m.city === city);
  const services = db.services().filter((s) => s.is_active);
  // «от X ₸» — по выбранной категории, если она задана
  const minPrice = (own: typeof services, fallback?: number) => {
    const list = category ? own.filter((x) => x.category === category) : own;
    if (!list.length) return fallback ?? 0;
    return Math.min(...list.map((x) => x.price));
  };
  const salonItems: SearchItem[] = db.salons().filter((s) => s.city === city).map((s: Salon) => {
    const ms = masters.filter((m) => m.salon_id === s.id);
    return {
      kind: 'salon',
      id: s.id,
      name: s.name,
      subtitle: localize(s.description),
      city: s.city,
      district: s.district,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      rating: s.rating,
      reviews_count: s.reviews_count,
      categories: s.categories,
      price_level: s.price_level,
      min_price: minPrice(services.filter((x) => x.salon_id === s.id), s.min_price),
      nearest_slot: db.nearestSlot(ms, category),
      home_visit: false,
      distance_km: null,
      salon: s,
      master: null,
    };
  });
  const privateItems: SearchItem[] = masters
    .filter((m: Master) => m.salon_id === null && m.lat !== null && m.lng !== null)
    .map((m) => {
      const own = services.filter((s) => s.master_ids.includes(m.id));
      return {
        kind: 'private',
        id: m.id,
        name: m.name,
        subtitle: localize(m.bio),
        city: m.city,
        district: m.district!,
        address: m.address ?? '',
        lat: m.lat!,
        lng: m.lng!,
        rating: m.rating,
        reviews_count: m.reviews_count,
        categories: m.categories,
        price_level: PRIVATE_PRICE_LEVEL[m.id] ?? 2,
        min_price: minPrice(own),
        nearest_slot: db.nearestSlot([m], category),
        home_visit: m.home_visit,
        distance_km: null,
        salon: null,
        master: m,
      };
    });
  return [...salonItems, ...privateItems];
}

export function matchesQuery(item: SearchItem, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  const services = db.services().filter((s) => s.is_active && (item.kind === 'salon' ? s.salon_id === item.id : s.master_ids.includes(item.id)));
  const hay = [item.name, item.address, item.subtitle, ...services.map((s) => allLangs(s.name)), ...(item.master ? [allLangs(item.master.role)] : [])].join(' ').toLowerCase();
  // грубая «основа» слова: брови → бров (бровей), brows → brow (brow shaping), окрашивание → окрашиван
  const stem = (w: string) => (w.length > 4 ? w.slice(0, Math.max(4, w.length - 2)) : w);
  return needle.split(/\s+/).every((w) => hay.includes(stem(w)));
}

export const search = {
  /**
   * GET /search — единая выдача салонов и частных мастеров для каталога и карты.
   * Параметры — см. SearchFilters.
   */
  async list(f: SearchFilters = {}): Promise<Paginated<SearchItem>> {
    let items = buildItems(f.city ?? 'almaty', f.category);
    const today = todayKey();
    if (f.category) items = items.filter((i) => i.categories.includes(f.category!));
    if (f.district) items = items.filter((i) => i.district === f.district);
    if (f.kind) items = items.filter((i) => i.kind === f.kind);
    if (f.price_level) items = items.filter((i) => i.price_level === f.price_level);
    if (f.price_min !== undefined) items = items.filter((i) => i.min_price >= f.price_min!);
    if (f.price_max !== undefined) items = items.filter((i) => i.min_price <= f.price_max!);
    if (f.rating_min) items = items.filter((i) => i.rating >= f.rating_min!);
    if (f.available_today) items = items.filter((i) => i.nearest_slot?.starts_at.startsWith(today));
    if (f.date) {
      const ms = db.masters();
      // 'weekend' — ближайшие суббота и воскресенье (если сегодня выходной — с сегодняшнего дня)
      const wd = weekdayOf(today);
      const sat = wd === 7 ? today : addDays(today, (6 - wd + 7) % 7);
      const days = f.date === 'weekend' ? (wd === 7 ? [today] : [sat, addDays(sat, 1)]) : [f.date];
      items = items.filter((i) => {
        const list = i.kind === 'salon' ? ms.filter((m) => m.salon_id === i.id) : ms.filter((m) => m.id === i.id);
        return days.some((d) => !!db.nearestSlot(list, f.category, 1, d));
      });
    }
    if (f.q) items = items.filter((i) => matchesQuery(i, f.q!));
    if (f.near_lat !== undefined && f.near_lng !== undefined) {
      items = items.map((i) => ({ ...i, distance_km: Math.round(haversineKm([f.near_lat!, f.near_lng!], [i.lat, i.lng]) * 10) / 10 }));
    }
    const sort = f.sort ?? 'rating';
    const far = '9999';
    items = [...items].sort((a, b) => {
      if (f.near_lat !== undefined && !f.sort) return (a.distance_km ?? 0) - (b.distance_km ?? 0);
      switch (sort) {
        case 'price_asc':
          return a.min_price - b.min_price;
        case 'price_desc':
          return b.min_price - a.min_price;
        case 'reviews':
          return b.reviews_count - a.reviews_count;
        case 'nearest_slot':
          return (a.nearest_slot?.starts_at ?? far).localeCompare(b.nearest_slot?.starts_at ?? far);
        default:
          return b.rating - a.rating || b.reviews_count - a.reviews_count;
      }
    });
    const offset = f.offset ?? 0;
    const limit = f.limit ?? 100;
    return delay({ items: items.slice(offset, offset + limit), total: items.length });
  },
};
