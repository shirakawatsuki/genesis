/** Детерминированные UUID для моков: uuid('a', 1) → "a0000000-0000-4000-8000-000000000001" */
export function uuid(ns: string, n: number): string {
  return `${ns.padEnd(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;
}
