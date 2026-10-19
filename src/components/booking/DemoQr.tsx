import { useMemo } from 'react';
import { hashString, seeded } from '@/lib/rand';

/** Нейтральная заглушка QR-кода для демо-оплаты: узор детерминирован по seed, отсканировать его нельзя */
export function DemoQr({ seed, size = 184, label }: { seed: string; size?: number; label: string }) {
  const N = 25;
  const cells = useMemo(() => {
    const rnd = seeded(`qr-${hashString(seed)}`);
    const out: Array<[number, number]> = [];
    const finder = (x: number, y: number) => (x < 8 && y < 8) || (x >= N - 8 && y < 8) || (x < 8 && y >= N - 8);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!finder(x, y) && rnd() < 0.48) out.push([x, y]);
    return out;
  }, [seed]);
  const eye = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} rx={1.2} fill="currentColor" />
      <rect x={x + 1} y={y + 1} width={5} height={5} rx={0.8} fill="#fff" />
      <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.6} fill="currentColor" />
    </g>
  );
  return (
    <svg width={size} height={size} viewBox={`-2 -2 ${N + 4} ${N + 4}`} role="img" aria-label={label} style={{ color: 'var(--navy-deep)', background: '#fff', borderRadius: 12 }}>
      {cells.map(([x, y]) => <rect key={`${x}.${y}`} x={x + 0.08} y={y + 0.08} width={0.84} height={0.84} rx={0.2} fill="currentColor" />)}
      {eye(0, 0)}
      {eye(N - 7, 0)}
      {eye(0, N - 7)}
    </svg>
  );
}
