import type { Category, NailTag } from '@/types';
import { PHOTO_GROUPS } from '@/data/photoTags';

/**
 * ИМИТАЦИЯ распознавания фото работы (категория и признаки) (в полной версии — ИИ на бэкенде).
 * Считаем простую статистику пикселей (яркость, насыщенность, «пёстрость», пропорции)
 * и по ней детерминированно выбираем признаки. Однотонное/пустое фото — «не распознано».
 */
export interface VisionResult {
  recognized: boolean;
  /** определённая категория (её можно сменить вручную) */
  category: Category;
  tags: string[];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('bad-image'));
    img.src = src;
  });
}

interface Stats { lum: number; sat: number; edges: number; warm: number; sd: number; dark: number; skin: number; portrait: boolean }

export async function analyzePhoto(dataUrl: string, hint?: Category): Promise<VisionResult> {
  const img = await loadImage(dataUrl);
  const W = 64;
  const H = Math.max(8, Math.round((img.height / img.width) * W));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { recognized: false, category: hint ?? 'nails', tags: [] };
  ctx.drawImage(img, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H).data;
  let lum = 0, lum2 = 0, sat = 0, edges = 0, warm = 0, dark = 0, skin = 0;
  const n = W * H;
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    lum += y;
    lum2 += y * y;
    sat += max ? (max - min) / max : 0;
    warm += r > b ? 1 : 0;
    if (y < 60) dark++;
    // «телесные» пиксели: r > g > b, умеренная насыщенность
    if (r > 95 && g > 40 && b > 20 && r > g && g > b && r - b > 15 && (max - min) / max < 0.6) skin++;
    if (i % W) edges += Math.abs(y - prev);
    prev = y;
  }
  lum /= n;
  sat /= n;
  edges /= n;
  warm /= n;
  dark /= n;
  skin /= n;
  const sd = Math.sqrt(Math.max(0, lum2 / n - lum * lum));
  // слишком однородное изображение — маникюра на нём не видно
  if (sd < 10 || edges < 2) return { recognized: false, category: hint ?? 'nails', tags: [] };
  const st: Stats = { lum, sat, edges, warm, sd, dark, skin, portrait: img.height > img.width * 1.15 };
  const category = hint ?? guessCategory(st);
  if (category !== 'nails') return { recognized: true, category, tags: guessTags(category, st) };

  const tags: NailTag[] = [];
  const busy = edges > 22 || sd > 70;
  tags.push(busy ? 'xlong' : edges > 14 ? 'long' : edges > 8 ? 'medium' : 'short');
  tags.push(img.height > img.width * 1.15 ? (busy ? 'stiletto' : 'almond') : sat > 0.45 ? 'ballerina' : 'square');
  tags.push(busy ? 'acrylic' : edges > 14 ? 'extension' : lum > 175 && sat < 0.25 ? 'french' : 'gel');
  if (busy && sat > 0.4) tags.push('extreme', '3d');
  else if (sat > 0.45) tags.push('rhinestones');
  else if (edges > 12) tags.push('art');
  else tags.push('solid');
  if (warm > 0.8 && !tags.includes('french') && lum > 150) tags.push('french');
  return { recognized: true, category, tags: Array.from(new Set(tags)) };
}

/** Категория по простым признакам изображения (имитация классификатора) */
function guessCategory(s: Stats): Category {
  if (s.dark > 0.45 && s.sat < 0.25) return s.edges > 14 ? 'tattoo' : 'barber';
  if (s.sat > 0.45 && s.edges > 14) return 'nails';
  if (s.skin > 0.35) return s.sat > 0.35 ? 'makeup' : s.edges < 8 ? 'face' : 'brows';
  if (s.portrait && s.warm > 0.6) return 'hair';
  if (s.lum > 190) return 'piercing';
  return s.warm > 0.55 ? 'hair' : 'nails';
}

/** 2–4 признака внутри категории: по одному из групп, выбор зависит от статистики фото (детерминированно) */
function guessTags(c: Category, s: Stats): string[] {
  const k = Math.round(s.lum / 8 + s.sat * 40 + s.edges * 2 + s.sd);
  return PHOTO_GROUPS[c].flatMap((g, i) => {
    if (i > 2 && k % 2) return [];
    return [g.tags[(k + i * 3) % g.tags.length]];
  });
}
