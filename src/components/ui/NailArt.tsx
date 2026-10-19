import { useId } from 'react';
import type { NailLook } from '@/types';

/** Иллюстрация работы маникюра по признакам (длина, форма, техника, дизайн). Вместо фото в демо. */
const LEN = { short: 16, medium: 26, long: 38, xlong: 54 } as const;
const FINGERS = [
  { x: 52, base: 104, w: 22 },
  { x: 84, base: 92, w: 24 },
  { x: 117, base: 88, w: 24 },
  { x: 149, base: 98, w: 22 },
];

function nailPath(shape: NailLook['shape'], x: number, base: number, w: number, len: number): string {
  const l = x - w / 2;
  const r = x + w / 2;
  const top = base - len;
  switch (shape) {
    case 'square':
      return `M${l},${base} L${l},${top + 3} Q${l},${top} ${l + 3},${top} L${r - 3},${top} Q${r},${top} ${r},${top + 3} L${r},${base} Z`;
    case 'almond':
      return `M${l},${base} L${l},${base - len * 0.55} Q${l + 1},${top} ${x},${top} Q${r - 1},${top} ${r},${base - len * 0.55} L${r},${base} Z`;
    case 'stiletto':
      return `M${l},${base} L${l},${base - len * 0.4} Q${l + w * 0.18},${base - len * 0.82} ${x},${top} Q${r - w * 0.18},${base - len * 0.82} ${r},${base - len * 0.4} L${r},${base} Z`;
    case 'ballerina':
      return `M${l},${base} L${l + w * 0.06},${base - len * 0.5} L${x - w * 0.3},${top + 1} Q${x},${top - 1} ${x + w * 0.3},${top + 1} L${r - w * 0.06},${base - len * 0.5} L${r},${base} Z`;
  }
}

export function NailArt({ look }: { look: NailLook }) {
  const uid = useId().replace(/:/g, '');
  const len = LEN[look.length];
  const [main, accent] = look.colors;
  const has = (d: NailLook['design'][number]) => look.design.includes(d);
  const french = look.technique.includes('french');
  return (
    <svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      <defs>
        <linearGradient id={`sk${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F3D6C3" />
          <stop offset="1" stopColor="#E2B79F" />
        </linearGradient>
      </defs>
      {FINGERS.map((f, i) => {
        const d = nailPath(look.shape, f.x, f.base, f.w - 6, len);
        const top = f.base - len;
        return (
          <g key={i}>
            {/* палец */}
            <rect x={f.x - f.w / 2} y={f.base - 6} width={f.w} height={170 - f.base} rx={f.w / 2} fill={`url(#sk${uid})`} />
            <clipPath id={`n${uid}${i}`}><path d={d} /></clipPath>
            <path d={d} fill={main} stroke="rgba(0,0,0,0.12)" strokeWidth={0.8} />
            {french && <rect x={f.x - f.w} y={top - 2} width={f.w * 2} height={len * 0.38 + 2} fill={accent === main ? '#fff' : accent} clipPath={`url(#n${uid}${i})`} />}
            {has('art') && <path d={`M${f.x - 8},${f.base - len * 0.3} q4,-8 8,0 t8,0`} fill="none" stroke={accent} strokeWidth={1.6} strokeLinecap="round" clipPath={`url(#n${uid}${i})`} />}
            {has('rhinestones') && (i % 2 === 1 || has('extreme')) && [0.25, 0.45, 0.65].map((k, j) => (
              <circle key={j} cx={f.x + (j - 1) * 3.2} cy={f.base - len * k} r={1.8} fill="#fff" stroke={accent} strokeWidth={0.6} />
            ))}
            {has('3d') && i === 1 && [0, 72, 144, 216, 288].map((a) => (
              <circle key={a} cx={f.x + Math.cos((a * Math.PI) / 180) * 3.4} cy={f.base - len * 0.45 + Math.sin((a * Math.PI) / 180) * 3.4} r={2.6} fill={accent} stroke="rgba(0,0,0,0.15)" strokeWidth={0.5} />
            ))}
            {has('extreme') && (
              <>
                {/* шипы по краю и цепочка */}
                {[0.3, 0.55].map((k, j) => (
                  <path key={j} d={`M${f.x - (f.w - 6) / 2},${f.base - len * k} l-4,-2 l4,-3 Z M${f.x + (f.w - 6) / 2},${f.base - len * k} l4,-2 l-4,-3 Z`} fill={accent} />
                ))}
                {i === 2 && [0, 1, 2, 3].map((j) => <ellipse key={j} cx={f.x + 6 + j * 3} cy={f.base - len * 0.2 + j * 4} rx={1.8} ry={1.2} fill="none" stroke="#D9D9E3" strokeWidth={0.9} />)}
              </>
            )}
            {/* блик */}
            <path d={`M${f.x - 4},${f.base - 4} L${f.x - 4},${top + len * 0.35}`} stroke="rgba(255,255,255,0.55)" strokeWidth={1.6} strokeLinecap="round" clipPath={`url(#n${uid}${i})`} />
          </g>
        );
      })}
    </svg>
  );
}
