import type { PrepayPolicy } from '@/types';

/** Тату и пирсинг: депозит обязателен, даже если салон выключил предоплату */
export const REFERENCE_DEPOSIT: PrepayPolicy = { enabled: true, mode: 'percent', amount: 0, percent: 20 };
const MIN_REFERENCE_DEPOSIT = 2000;

/** Сумма предоплаты для услуги стоимостью total ₸ по правилу исполнителя */
export function prepayAmount(policy: PrepayPolicy | null | undefined, total: number, needsReference = false): number {
  const p = policy?.enabled ? policy : needsReference ? REFERENCE_DEPOSIT : null;
  if (!p || total <= 0) return 0;
  let v = p.mode === 'fixed' ? p.amount : Math.round((total * p.percent) / 100 / 100) * 100;
  if (needsReference) v = Math.max(v, MIN_REFERENCE_DEPOSIT);
  return Math.max(0, Math.min(v, total));
}
