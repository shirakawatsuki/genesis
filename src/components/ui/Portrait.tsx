import { useId } from 'react';
import { hashString } from '@/lib/rand';
import { paletteFor } from './Cover';

/** Аватар-портрет мастера (силуэт с причёской) вместо инициалов. Цвета и причёска зависят от seed. */
export type HairStyle = 'long' | 'bob' | 'bun' | 'curly' | 'short' | 'fade';
const SKIN = ['#F3D6C3', '#E9C4AE', '#D9A98C', '#C99474'];
const HAIR = ['#1B1B24', '#3A2A22', '#5B3A29', '#8A5A3C', '#C9A27A', '#2A2F45'];

export function Portrait({ seed, style, size = 48, label, className }: { seed: string; style?: HairStyle; size?: number; label?: string; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const h = hashString(seed);
  const p = paletteFor(seed + 'p');
  const skin = SKIN[h % SKIN.length];
  const hairC = HAIR[(h >> 3) % HAIR.length];
  const hs: HairStyle = style ?? (['long', 'bob', 'bun', 'curly', 'short'] as HairStyle[])[(h >> 5) % 5];
  const back = {
    long: <path d="M24 30 C24 12 76 12 76 30 L80 78 C70 84 30 84 20 78 Z" fill={hairC} />,
    bob: <path d="M24 32 C22 12 78 12 76 32 L78 58 C70 64 30 64 22 58 Z" fill={hairC} />,
    bun: <><circle cx="50" cy="12" r="10" fill={hairC} /><path d="M27 34 C26 16 74 16 73 34 Z" fill={hairC} /></>,
    curly: <g fill={hairC}>{[[30, 26], [40, 18], [52, 16], [64, 20], [72, 30], [26, 40], [76, 42], [28, 54], [74, 56]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={10} />)}</g>,
    short: <path d="M28 32 C28 14 72 14 72 32 C68 24 32 24 28 32 Z" fill={hairC} />,
    fade: <path d="M30 30 C30 16 70 16 70 30 C64 26 36 26 30 30 Z" fill={hairC} />,
  }[hs];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={className} style={{ borderRadius: '50%', flexShrink: 0, display: 'block' }}>
      <defs>
        <linearGradient id={`${uid}b`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={p.bg[0]} />
          <stop offset="1" stopColor={p.bg[1]} />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${uid}b)`} />
      <circle cx="78" cy="20" r="26" fill="#fff" opacity={0.08} />
      {back}
      {/* плечи и шея */}
      <path d="M16 100 C18 80 34 72 50 72 C66 72 82 80 84 100 Z" fill={p.accent} />
      <rect x="43" y="56" width="14" height="18" rx="6" fill={skin} />
      {/* голова */}
      <ellipse cx="50" cy="42" rx="17" ry="20" fill={skin} />
      {/* чёлка / верх причёски */}
      {hs === 'long' || hs === 'bob' ? <path d="M32 40 C32 22 68 20 68 38 C60 30 44 28 32 40 Z" fill={hairC} /> : null}
      {hs === 'bun' ? <path d="M33 38 C34 24 66 24 67 38 C58 30 42 30 33 38 Z" fill={hairC} /> : null}
      {hs === 'fade' ? <path d="M37 58 C40 68 60 68 63 58 C60 62 40 62 37 58 Z" fill={hairC} opacity={0.85} /> : null}
      <path d="M40 36 L40 48" stroke="#fff" strokeOpacity={0.25} strokeWidth={3} strokeLinecap="round" />
    </svg>
  );
}
