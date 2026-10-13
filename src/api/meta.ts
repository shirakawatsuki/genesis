import type { City } from '@/types';
import { CATEGORIES, DISTRICTS } from '@/data';
import { CITIES, DEFAULT_CITY } from '@/data/cities';

/** Справочники (GET /meta/cities, /meta/categories, /meta/districts?city=). Синхронные — меняются редко и зашиты в сборку. */
export const meta = {
  cities: () => CITIES,
  defaultCity: () => DEFAULT_CITY,
  isCity: (v: string | undefined | null): v is City => CITIES.some((c) => c.id === v),
  city: (id: City) => CITIES.find((c) => c.id === id) ?? CITIES[0],
  categories: () => CATEGORIES,
  districts: (city: City = DEFAULT_CITY) => DISTRICTS.filter((d) => d.city === city),
  cityCenter: (city: City = DEFAULT_CITY) => (CITIES.find((c) => c.id === city) ?? CITIES[0]).center,
};
