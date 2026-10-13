import type { Category } from '@/types';

/**
 * Категории в порядке показа. Градиенты — одна сине-фиолетовая гамма Genesis с мягкими сдвигами
 * оттенка, чтобы ряд карточек смотрелся единым. Иконки — src/components/icons.
 */
export const CATEGORIES: Array<{ id: Category; gradient: [string, string] }> = [
  { id: 'hair', gradient: ['#3E7BFA', '#6A5CFF'] },
  { id: 'nails', gradient: ['#5A63F6', '#8E5CFF'] },
  { id: 'brows', gradient: ['#4C6FF2', '#7C6BFF'] },
  { id: 'makeup', gradient: ['#6A5CFF', '#9B63F2'] },
  { id: 'face', gradient: ['#3A86EE', '#5E6BFF'] },
  { id: 'epilation', gradient: ['#3F74E0', '#6C86F5'] },
  { id: 'barber', gradient: ['#33456C', '#4F5FA6'] },
  { id: 'tattoo', gradient: ['#25335A', '#5B4BD6'] },
  { id: 'piercing', gradient: ['#5560E6', '#8873FF'] },
];
