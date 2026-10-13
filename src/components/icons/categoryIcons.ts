import type { Category } from '@/types';

/**
 * Линейные иконки категорий Genesis: сетка 24×24, stroke 1.75, скруглённые концы и углы, без заливки.
 * Хранятся как данные, чтобы рендериться и React-компонентом, и SVG-строкой (метки карты).
 */
export type IconShape =
  | { t: 'path'; d: string }
  | { t: 'circle'; cx: number; cy: number; r: number }
  | { t: 'rect'; x: number; y: number; w: number; h: number; rx: number };

export const CATEGORY_ICONS: Record<Category, IconShape[]> = {
  // фен
  hair: [
    { t: 'circle', cx: 9, cy: 9.5, r: 5.5 },
    { t: 'circle', cx: 9, cy: 9.5, r: 1.75 },
    { t: 'path', d: 'M14.2 7.6 20 6.5v6l-5.8-1.1' },
    { t: 'path', d: 'm8 15 -1.2 5.5h3.4l1.2-5.6' },
  ],
  // флакон лака
  nails: [
    { t: 'rect', x: 9.5, y: 2.75, w: 5, h: 4.5, rx: 1 },
    { t: 'rect', x: 6.5, y: 7.25, w: 11, h: 14, rx: 3 },
    { t: 'path', d: 'M10 11.5v5' },
  ],
  // бровь и глаз с ресницами
  brows: [
    { t: 'path', d: 'M4.5 7.5c2.2-1.7 4.8-2.5 7.5-2.5s5.3.8 7.5 2.5' },
    { t: 'path', d: 'M3 14.5s3.4-4.5 9-4.5 9 4.5 9 4.5-3.4 4.5-9 4.5-9-4.5-9-4.5Z' },
    { t: 'circle', cx: 12, cy: 14.5, r: 2.25 },
  ],
  // помада
  makeup: [
    { t: 'rect', x: 7, y: 13, w: 10, h: 8.25, rx: 1.75 },
    { t: 'path', d: 'M8.75 13V9.25h6.5V13' },
    { t: 'path', d: 'M10.25 9.25V5.6L14 2.75v6.5' },
  ],
  // лицо с закрытыми глазами и бликом
  face: [
    { t: 'path', d: 'M11 3.5c3.9 0 6.75 3.3 6.75 8.1S14.8 21 11 21s-6.75-4.6-6.75-9.4S7.1 3.5 11 3.5Z' },
    { t: 'path', d: 'M7.8 12c.7.6 1.7.6 2.3 0' },
    { t: 'path', d: 'M11.9 12c.7.6 1.7.6 2.3 0' },
    { t: 'path', d: 'M9.2 16c1.1.8 2.5.8 3.6 0' },
    { t: 'path', d: 'M19.75 2.5v3M18.25 4h3' },
  ],
  // лист (сахар, воск, натуральный уход)
  epilation: [
    { t: 'path', d: 'M5 19C5 10.5 10.5 5 19 5c0 8.5-5.5 14-14 14Z' },
    { t: 'path', d: 'M5 19 13 11' },
    { t: 'path', d: 'M9.5 14.5h3.2M12 12V8.8' },
  ],
  // ножницы барбера
  barber: [
    { t: 'circle', cx: 6.5, cy: 17.5, r: 3 },
    { t: 'circle', cx: 17.5, cy: 17.5, r: 3 },
    { t: 'path', d: 'M8.6 15.4 18.5 3' },
    { t: 'path', d: 'M15.4 15.4 5.5 3' },
  ],
  // тату-машинка (ротор-ручка) и капля краски
  tattoo: [
    { t: 'path', d: 'M15 3 21 9' },
    { t: 'path', d: 'M13.5 4.75 19.25 10.5 11.75 18 6 12.25Z' },
    { t: 'path', d: 'M6 18 3 21' },
    { t: 'path', d: 'M10 8.75 15.25 14' },
    { t: 'path', d: 'M19 15.75s-1.9 2.15-1.9 3.25a1.9 1.9 0 0 0 3.8 0c0-1.1-1.9-3.25-1.9-3.25Z' },
  ],
  // кольцо-подкова с шариками
  piercing: [
    { t: 'path', d: 'M7.7 8.6a7.25 7.25 0 1 0 8.6 0' },
    { t: 'circle', cx: 7.2, cy: 6.4, r: 1.9 },
    { t: 'circle', cx: 16.8, cy: 6.4, r: 1.9 },
  ],
};

const ATTRS = 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';

/** SVG-строка для мест, где нет React (divIcon у Leaflet) */
export function categoryIconSvg(category: Category, size = 16): string {
  const inner = CATEGORY_ICONS[category]
    .map((s) =>
      s.t === 'path'
        ? `<path d="${s.d}"/>`
        : s.t === 'circle'
          ? `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}"/>`
          : `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.rx}"/>`,
    )
    .join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" ${ATTRS} aria-hidden="true" focusable="false">${inner}</svg>`;
}
