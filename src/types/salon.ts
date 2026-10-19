import type { PrepayPolicy } from './prepay';
import type { Category, City, District, ID, KZT, LocalizedText, Photo, WeeklyHours } from './common';

export interface Salon {
  id: ID;
  name: string;
  city: City;
  district: District;
  address: string;
  lat: number;
  lng: number;
  rating: number;
  reviews_count: number;
  photos: Photo[];
  working_hours: WeeklyHours;
  categories: Category[];
  /** 1 — эконом, 2 — средний, 3 — премиум */
  price_level: 1 | 2 | 3;
  description: LocalizedText;
  phone: string;
  instagram: string | null;
  amenities: LocalizedText[];
  /** минимальная цена услуги — денормализовано для карточек */
  min_price: KZT;
  masters_count: number;
  /** правило предоплаты салона */
  prepay_policy: PrepayPolicy;
  created_at: string;
}
