import type { City } from '@/types';

/** Города платформы. center — точка, на которой открывается карта; radius_km — «пользователь в городе». */
export const CITIES: Array<{ id: City; center: [number, number]; zoom: number; radius_km: number }> = [
  { id: 'almaty', center: [43.238, 76.946], zoom: 12, radius_km: 45 },
  { id: 'astana', center: [51.169, 71.449], zoom: 12, radius_km: 35 },
];

export const DEFAULT_CITY: City = 'almaty';
