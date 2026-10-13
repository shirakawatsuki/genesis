import type { Category } from '@/types';

export const CATEGORIES: Array<{ id: Category; emoji: string; gradient: [string, string] }> = [
  { id: 'hair', emoji: '✂️', gradient: ['#3E7BFA', '#7C5CFF'] },
  { id: 'nails', emoji: '💅', gradient: ['#D98BA6', '#9A6BFF'] },
  { id: 'brows', emoji: '👁️', gradient: ['#E6A06C', '#C2577A'] },
  { id: 'makeup', emoji: '💄', gradient: ['#C2577A', '#7C5CFF'] },
  { id: 'face', emoji: '🧖‍♀️', gradient: ['#2BA6A0', '#3E7BFA'] },
  { id: 'epilation', emoji: '🌿', gradient: ['#6CBF8A', '#2B7A9A'] },
  { id: 'barber', emoji: '🪒', gradient: ['#4A5D89', '#1E2A47'] },
  { id: 'tattoo', emoji: '🖋️', gradient: ['#1E2A47', '#7C5CFF'] },
  { id: 'piercing', emoji: '💎', gradient: ['#6C7FD8', '#33456C'] },
];
