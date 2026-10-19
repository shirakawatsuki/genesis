import type { Category } from '@/types';

/**
 * Фото категорий из src/assets/categories (имя файла — название категории по-русски или id).
 * Подхватываются при сборке; нет файла — у карточки остаётся градиент.
 */
const files = import.meta.glob('/src/assets/categories/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const RU: Record<string, Category> = {
  'волосы': 'hair', 'ногти': 'nails', 'брови и ресницы': 'brows', 'брови': 'brows', 'макияж': 'makeup',
  'уход за лицом': 'face', 'эпиляция': 'epilation', 'барбер': 'barber', 'тату': 'tattoo', 'пирсинг': 'piercing',
};
const IDS = new Set<Category>(['hair', 'nails', 'brows', 'makeup', 'face', 'epilation', 'barber', 'tattoo', 'piercing']);

export const CATEGORY_PHOTOS: Partial<Record<Category, string>> = {};
for (const [path, url] of Object.entries(files)) {
  const name = decodeURIComponent(path.split('/').pop()!.replace(/\.[^.]+$/, '')).trim().toLowerCase().replace(/[_-]+/g, ' ');
  const id = (IDS.has(name as Category) ? name : RU[name]) as Category | undefined;
  if (id) CATEGORY_PHOTOS[id] = url;
}
