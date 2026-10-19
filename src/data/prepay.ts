import type { PrepayPolicy } from '@/types';

/**
 * Seed-правила предоплаты: эконом — без предоплаты, средний уровень — фиксированно 2 000 ₸,
 * премиум — 25 %, тату-студии — 20 %. В кабинете салона правило меняется (localStorage).
 */
export function seedPrepayPolicy(level: 1 | 2 | 3, ink: boolean): PrepayPolicy {
  if (ink) return { enabled: true, mode: 'percent', amount: 2000, percent: 20 };
  if (level === 3) return { enabled: true, mode: 'percent', amount: 2000, percent: 25 };
  if (level === 2) return { enabled: true, mode: 'fixed', amount: 2000, percent: 20 };
  return { enabled: false, mode: 'fixed', amount: 2000, percent: 20 };
}
