import type { City, District } from '@/types';

/** Районы городов. center — точка внутри района (для карты и «Рядом со мной»). */
export const DISTRICTS: Array<{ id: District; city: City; center: [number, number] }> = [
  // Алматы
  { id: 'almaly', city: 'almaty', center: [43.2531, 76.9127] },
  { id: 'bostandyk', city: 'almaty', center: [43.2147, 76.9039] },
  { id: 'medeu', city: 'almaty', center: [43.2389, 76.9603] },
  { id: 'auezov', city: 'almaty', center: [43.2286, 76.8494] },
  { id: 'zhetysu', city: 'almaty', center: [43.2848, 76.9248] },
  { id: 'turksib', city: 'almaty', center: [43.3216, 76.9601] },
  { id: 'nauryzbay', city: 'almaty', center: [43.1907, 76.7965] },
  { id: 'alatau', city: 'almaty', center: [43.2771, 76.8349] },
  // Астана
  { id: 'astana_almaty', city: 'astana', center: [51.1530, 71.4810] },
  { id: 'baikonyr', city: 'astana', center: [51.1650, 71.4420] },
  { id: 'esil', city: 'astana', center: [51.1180, 71.4230] },
  { id: 'saryarka', city: 'astana', center: [51.1790, 71.4020] },
  { id: 'nura', city: 'astana', center: [51.0860, 71.3900] },
];

/** Центр Алматы — площадь Республики (оставлено для совместимости) */
export const ALMATY_CENTER: [number, number] = [43.2389, 76.9286];
