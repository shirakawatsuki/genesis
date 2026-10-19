import type { NailTag } from '@/types';

/**
 * ИМИТАЦИЯ распознавания маникюра по фото (в полной версии — ИИ на бэкенде).
 * Считаем простую статистику пикселей (яркость, насыщенность, «пёстрость», пропорции)
 * и по ней детерминированно выбираем признаки. Однотонное/пустое фото — «не распознано».
 */
export interface VisionResult {
  recognized: boolean;
  tags: NailTag[];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('bad-image'));
    img.src = src;
  });
}

export async function analyzeNailPhoto(dataUrl: string): Promise<VisionResult> {
  const img = await loadImage(dataUrl);
  const W = 64;
  const H = Math.max(8, Math.round((img.height / img.width) * W));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { recognized: false, tags: [] };
  ctx.drawImage(img, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H).data;
  let lum = 0, lum2 = 0, sat = 0, edges = 0, warm = 0;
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
    if (i % W) edges += Math.abs(y - prev);
    prev = y;
  }
  lum /= n;
  sat /= n;
  edges /= n;
  warm /= n;
  const sd = Math.sqrt(Math.max(0, lum2 / n - lum * lum));
  // слишком однородное изображение — маникюра на нём не видно
  if (sd < 10 || edges < 2) return { recognized: false, tags: [] };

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
  return { recognized: true, tags: Array.from(new Set(tags)) };
}
