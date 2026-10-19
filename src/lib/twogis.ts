import type { City } from '@/types';

/** Ссылки на 2GIS. Порядок координат у 2GIS — долгота,широта. */
export const twoGisPlaceUrl = (city: City, lat: number, lng: number) => `https://2gis.kz/${city}/geo/${lng},${lat}`;
export const twoGisRouteUrl = (city: City, lat: number, lng: number) => `https://2gis.kz/${city}/directions/points/%7C${lng},${lat}`;
