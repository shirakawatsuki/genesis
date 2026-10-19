import type { Category, City, District, ID, KZT } from './common';
import type { Salon } from './salon';
import type { Master } from './master';
import type { NearestSlot } from './booking';

export type ProviderKind = 'salon' | 'private';
export type SortKey = 'rating' | 'price_asc' | 'price_desc' | 'nearest_slot' | 'reviews';

/** Query-параметры GET /search, /salons, /masters */
export interface SearchFilters {
  /** на бэкенде обязательный; по умолчанию almaty */
  city?: City;
  q?: string;
  category?: Category;
  district?: District;
  /** 1–3 */
  price_level?: number;
  /** цена «от» (min_price, ₸) не ниже / не выше; при category — по услугам этой категории */
  price_min?: number;
  price_max?: number;
  /** минимальный рейтинг */
  rating_min?: number;
  /** есть свободное окно сегодня */
  available_today?: boolean;
  /** YYYY-MM-DD — есть окно в эту дату; weekend — в ближайшие выходные */
  date?: string;
  kind?: ProviderKind;
  sort?: SortKey;
  /** для «Рядом со мной» */
  near_lat?: number;
  near_lng?: number;
  offset?: number;
  limit?: number;
}

/** Элемент выдачи каталога и карты: салон или частный мастер */
export interface SearchItem {
  kind: ProviderKind;
  id: ID;
  name: string;
  subtitle: string;
  city: City;
  district: District;
  address: string;
  lat: number;
  lng: number;
  rating: number;
  reviews_count: number;
  categories: Category[];
  price_level: 1 | 2 | 3;
  min_price: KZT;
  nearest_slot: NearestSlot | null;
  home_visit: boolean;
  /** км от точки near_lat/near_lng, если передана */
  distance_km: number | null;
  salon: Salon | null;
  master: Master | null;
}
