import type { District } from '@/types';

/** Районы Алматы. center — точка внутри района (для карты и «Рядом со мной»). */
export const DISTRICTS: Array<{ id: District; center: [number, number] }> = [
  { id: 'almaly', center: [43.2531, 76.9127] },
  { id: 'bostandyk', center: [43.2147, 76.9039] },
  { id: 'medeu', center: [43.2389, 76.9603] },
  { id: 'auezov', center: [43.2286, 76.8494] },
  { id: 'zhetysu', center: [43.2848, 76.9248] },
  { id: 'turksib', center: [43.3216, 76.9601] },
  { id: 'nauryzbay', center: [43.1907, 76.7965] },
  { id: 'alatau', center: [43.2771, 76.8349] },
];

/** Центр Алматы — площадь Республики */
export const ALMATY_CENTER: [number, number] = [43.2389, 76.9286];
