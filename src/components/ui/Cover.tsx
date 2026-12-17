import { useId, type ReactNode } from 'react';
import type { Category } from '@/types';
import { hashString } from '@/lib/rand';

/**
 * Обложка салона или мастера: flat-иллюстрация по теме в палитре сайта.
 * Цвет и композиция зависят от seed (id салона) и variant (номер фото в галерее) — карточки не повторяются.
 * Если салон загрузил своё фото, вместо обложки показывается оно (см. PhotoBox).
 */
interface Palette { bg: [string, string]; main: string; accent: string; light: string; ink: string }
const PALETTES: Palette[] = [
  { bg: ['#1E2A47', '#3E7BFA'], main: '#8FB1FF', accent: '#7C5CFF', light: '#EAF0FF', ink: '#0D1428' },
  { bg: ['#2A1E47', '#7C5CFF'], main: '#C9B8FF', accent: '#D98BA6', light: '#F6EEFF', ink: '#140D28' },
  { bg: ['#0D1428', '#4A5D89'], main: '#AEB8D6', accent: '#3E7BFA', light: '#EAF0FF', ink: '#070B16' },
  { bg: ['#4A1E3A', '#D98BA6'], main: '#F6C9D8', accent: '#7C5CFF', light: '#FFF1F5', ink: '#2A0D1E' },
  { bg: ['#123A3F', '#2BA6A0'], main: '#A6E3DE', accent: '#3E7BFA', light: '#ECFBF9', ink: '#082022' },
  { bg: ['#3D2A1E', '#E6A06C'], main: '#F6D2B4', accent: '#C2577A', light: '#FFF6EE', ink: '#22150B' },
  { bg: ['#1E2A47', '#C2577A'], main: '#F2B8CB', accent: '#8FB1FF', light: '#FFF0F4', ink: '#0D1428' },
  { bg: ['#33456C', '#9A6BFF'], main: '#D4C4FF', accent: '#2BA6A0', light: '#F4F0FF', ink: '#141A2E' },
];

export function paletteFor(seed: string): Palette {
  return PALETTES[hashString(seed) % PALETTES.length];
}

type Scene = (p: Palette, id: string) => ReactNode;

const tattoo: Scene = (p, id) => (
  <>
    {/* эскиз: роза линиями и пунктир трафарета */}
    <g fill="none" stroke={p.light} strokeWidth={2.2} strokeLinecap="round" opacity={0.9}>
      <path d="M196 92c10-14 30-12 34 2 4 13-8 26-22 24-12-2-16-14-8-22 7-6 17-2 16 6" />
      <path d="M182 100c-6 22 10 44 34 44s36-20 30-42" />
      <path d="M214 144c-4 14-2 26 6 36M220 160c10-6 20-4 26 4M214 166c-10-6-20-4-26 6" />
    </g>
    <path d="M150 60c40-20 90-10 110 30" fill="none" stroke={p.main} strokeWidth={1.6} strokeDasharray="2 6" strokeLinecap="round" />
    {/* тату-машинка */}
    <g transform="translate(70 40) rotate(28)">
      <rect x="0" y="0" width="34" height="64" rx="8" fill={`url(#${id}m)`} />
      <rect x="6" y="64" width="22" height="26" rx="4" fill={p.ink} opacity={0.85} />
      <rect x="14" y="90" width="6" height="34" rx="3" fill={p.main} />
      <path d="M17 124 l0 18" stroke={p.light} strokeWidth={2} strokeLinecap="round" />
      <circle cx="17" cy="20" r="9" fill={p.accent} />
      <circle cx="17" cy="20" r="4" fill={p.light} opacity={0.8} />
      <rect x="-14" y="30" width="14" height="8" rx="4" fill={p.main} opacity={0.8} />
      <path d="M4 8 L4 54" stroke="#fff" strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" />
    </g>
    {[[262, 54], [278, 70], [150, 160]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3 - i * 0.6} fill={p.light} opacity={0.8} />)}
  </>
);

const barber: Scene = (p, id) => (
  <>
    {/* полосатый столб */}
    <g transform="translate(232 34)">
      <rect x="-4" y="-8" width="40" height="12" rx="6" fill={p.light} />
      <rect x="-4" y="128" width="40" height="12" rx="6" fill={p.light} />
      <clipPath id={`${id}pole`}><rect x="2" y="4" width="28" height="124" rx="14" /></clipPath>
      <rect x="2" y="4" width="28" height="124" rx="14" fill="#fff" />
      <g clipPath={`url(#${id}pole)`}>
        {[-40, -10, 20, 50, 80, 110].map((y, i) => <path key={y} d={`M-10 ${y} L50 ${y + 34} L50 ${y + 48} L-10 ${y + 14} Z`} fill={i % 2 ? p.accent : '#C2304A'} />)}
      </g>
      <rect x="6" y="10" width="5" height="110" rx="2.5" fill="#fff" opacity={0.45} />
    </g>
    {/* кресло */}
    <g transform="translate(64 66)">
      <rect x="16" y="0" width="70" height="66" rx="14" fill={`url(#${id}m)`} />
      <rect x="6" y="56" width="90" height="22" rx="10" fill={p.main} />
      <rect x="0" y="40" width="14" height="34" rx="7" fill={p.ink} opacity={0.8} />
      <rect x="88" y="40" width="14" height="34" rx="7" fill={p.ink} opacity={0.8} />
      <rect x="46" y="78" width="10" height="30" fill={p.ink} opacity={0.85} />
      <ellipse cx="51" cy="112" rx="34" ry="6" fill={p.ink} opacity={0.7} />
      <rect x="24" y="8" width="8" height="48" rx="4" fill="#fff" opacity={0.3} />
    </g>
    {/* опасная бритва */}
    <g transform="translate(170 150) rotate(-18)">
      <path d="M0 0 h46 q8 0 8 8 v2 h-54 z" fill={p.light} />
      <rect x="-40" y="0" width="42" height="10" rx="5" fill={p.accent} />
    </g>
  </>
);

const nails: Scene = (p, id) => (
  <>
    {/* рука и ногти с дизайном */}
    {[[110, 70, 22], [140, 58, 24], [172, 62, 24], [202, 80, 22]].map(([x, top, w], i) => (
      <g key={i}>
        <rect x={x - w / 2} y={top + 20} width={w} height={150 - top} rx={w / 2} fill="#F3D6C3" />
        <path d={`M${x - w / 2 + 3} ${top + 34} L${x - w / 2 + 3} ${top + 12} Q${x} ${top - 14} ${x + w / 2 - 3} ${top + 12} L${x + w / 2 - 3} ${top + 34} Z`} fill={i % 2 ? p.accent : `url(#${id}m)`} />
        <path d={`M${x - 3} ${top + 30} L${x - 3} ${top + 8}`} stroke="#fff" strokeOpacity={0.6} strokeWidth={2} strokeLinecap="round" />
        {i === 1 && [0, 1, 2].map((k) => <circle key={k} cx={x + (k - 1) * 4} cy={top + 18} r={1.8} fill="#fff" />)}
      </g>
    ))}
    <path d="M86 200 Q90 150 100 130 L226 130 Q236 160 236 200 Z" fill="#E9C4AE" />
    {/* флакон лака */}
    <g transform="translate(250 92)">
      <rect x="6" y="0" width="16" height="26" rx="3" fill={p.ink} />
      <rect x="0" y="24" width="28" height="40" rx="9" fill={p.accent} />
      <rect x="5" y="30" width="5" height="26" rx="2.5" fill="#fff" opacity={0.45} />
    </g>
  </>
);

const hair: Scene = (p, id) => (
  <>
    {/* силуэт с объёмной причёской */}
    <g transform="translate(120 26)">
      <path d="M40 0 C-10 0 -18 60 -6 110 C0 140 20 160 30 174 L110 174 C100 140 112 110 104 70 C98 24 80 0 40 0 Z" fill={`url(#${id}m)`} />
      <path d="M44 34 C64 34 74 52 72 76 C70 98 58 112 44 112 C32 112 24 98 24 76 C24 52 30 34 44 34 Z" fill="#F3D6C3" />
      <path d="M24 70 C30 40 60 30 78 52 C70 40 40 38 30 66 Z" fill={p.ink} opacity={0.35} />
      <path d="M36 112 L36 132 L56 132 L54 112 Z" fill="#E9C4AE" />
      <path d="M10 174 C14 150 30 138 46 134 C62 138 80 150 86 174 Z" fill={p.accent} />
      <path d="M2 40 C0 80 10 120 24 150" stroke="#fff" strokeOpacity={0.35} strokeWidth={4} fill="none" strokeLinecap="round" />
    </g>
    {/* фен */}
    <g transform="translate(236 70) rotate(-12)">
      <rect x="0" y="0" width="56" height="30" rx="15" fill={p.light} />
      <rect x="50" y="6" width="14" height="18" rx="4" fill={p.ink} opacity={0.8} />
      <rect x="16" y="26" width="14" height="44" rx="6" fill={p.light} />
      <circle cx="16" cy="15" r="7" fill={p.accent} />
    </g>
    <path d="M300 58 q8 4 0 10 q-8 6 0 12" stroke={p.light} strokeWidth={2} fill="none" strokeLinecap="round" opacity={0.7} />
  </>
);

const brows: Scene = (p, id) => (
  <>
    {/* бровь, глаз с ресницами */}
    <path d="M86 70 Q160 26 236 64 Q160 44 86 78 Z" fill={p.ink} opacity={0.85} />
    <path d="M80 118 Q160 58 240 118 Q160 168 80 118 Z" fill={p.light} />
    <circle cx="160" cy="116" r="30" fill={`url(#${id}m)`} />
    <circle cx="160" cy="116" r="13" fill={p.ink} />
    <circle cx="170" cy="106" r="6" fill="#fff" opacity={0.85} />
    <path d="M80 118 Q160 58 240 118" fill="none" stroke={p.ink} strokeWidth={5} strokeLinecap="round" />
    {Array.from({ length: 11 }, (_, i) => {
      const x = 92 + i * 13.5;
      const y = 118 - Math.sin((i / 10) * Math.PI) * 44;
      return <path key={i} d={`M${x} ${y} q-4 -12 -2 -20`} stroke={p.ink} strokeWidth={3} strokeLinecap="round" fill="none" />;
    })}
    {[[262, 60], [276, 86], [56, 150]].map(([x, y], i) => <path key={i} d={`M${x} ${y - 7} L${x + 2} ${y - 2} L${x + 7} ${y} L${x + 2} ${y + 2} L${x} ${y + 7} L${x - 2} ${y + 2} L${x - 7} ${y} L${x - 2} ${y - 2} Z`} fill={p.light} opacity={0.85} />)}
  </>
);

const piercing: Scene = (p, id) => (
  <>
    {/* ухо, кольца и серьги */}
    <path d="M150 34 C206 34 226 82 216 116 C208 144 186 150 182 170 C178 192 154 196 146 178 C140 164 150 152 146 140 C140 120 116 112 116 78 C116 50 130 34 150 34 Z" fill="#F3D6C3" />
    <path d="M150 58 C178 58 192 82 186 104 C182 118 170 120 166 132" fill="none" stroke="#E2B79F" strokeWidth={6} strokeLinecap="round" />
    <circle cx="200" cy="58" r="11" fill="none" stroke={`url(#${id}m)`} strokeWidth={4} />
    <circle cx="214" cy="80" r="9" fill="none" stroke={p.light} strokeWidth={3.5} />
    <circle cx="160" cy="172" r="5" fill={p.light} />
    <circle cx="146" cy="160" r="4" fill={p.accent} />
    <circle cx="124" cy="74" r="3.5" fill={p.light} />
    {/* украшения рядом */}
    <circle cx="262" cy="134" r="20" fill="none" stroke={p.main} strokeWidth={5} />
    <circle cx="262" cy="114" r="5" fill={p.accent} />
    <circle cx="70" cy="70" r="14" fill="none" stroke={p.light} strokeWidth={4} opacity={0.8} />
    <path d="M60 150 l20 0" stroke={p.main} strokeWidth={5} strokeLinecap="round" />
    <circle cx="56" cy="150" r="6" fill={p.light} /><circle cx="84" cy="150" r="6" fill={p.light} />
  </>
);

const face: Scene = (p, id) => (
  <>
    {/* лицо и капли сыворотки */}
    <ellipse cx="142" cy="104" rx="52" ry="66" fill="#F3D6C3" />
    <path d="M98 70 C104 36 182 30 190 74 C176 52 112 52 98 70 Z" fill={p.ink} opacity={0.5} />
    <path d="M118 104 q10 8 20 0 M150 104 q10 8 20 0" stroke="#8C5E4A" strokeWidth={2.4} fill="none" strokeLinecap="round" />
    <path d="M134 140 q10 6 20 0" stroke="#C26A6A" strokeWidth={3} fill="none" strokeLinecap="round" />
    <ellipse cx="116" cy="124" rx="10" ry="6" fill="#F2A9A0" opacity={0.5} />
    <ellipse cx="170" cy="124" rx="10" ry="6" fill="#F2A9A0" opacity={0.5} />
    {/* пипетка */}
    <g transform="translate(232 36) rotate(18)">
      <rect x="4" y="0" width="16" height="22" rx="6" fill={p.ink} />
      <rect x="8" y="20" width="8" height="44" rx="4" fill={`url(#${id}m)`} />
      <path d="M12 64 l0 10" stroke={p.light} strokeWidth={2} strokeLinecap="round" />
    </g>
    {[[226, 120, 9], [250, 146, 6], [214, 156, 5]].map(([x, y, r], i) => (
      <path key={i} d={`M${x} ${y - r * 1.8} Q${x + r} ${y - r * 0.4} ${x + r} ${y} A${r} ${r} 0 1 1 ${x - r} ${y} Q${x - r} ${y - r * 0.4} ${x} ${y - r * 1.8} Z`} fill={i ? p.light : p.main} opacity={0.9} />
    ))}
  </>
);

const makeup: Scene = (p, id) => (
  <>
    {/* кисть, помада, пудреница */}
    <g transform="translate(90 40) rotate(-24)">
      <rect x="10" y="40" width="14" height="96" rx="7" fill={p.ink} />
      <rect x="8" y="30" width="18" height="16" rx="3" fill={p.light} />
      <path d="M8 32 C2 10 10 -6 17 -10 C24 -6 32 10 26 32 Z" fill={`url(#${id}m)`} />
    </g>
    <g transform="translate(178 60)">
      <rect x="0" y="40" width="30" height="64" rx="5" fill={p.ink} />
      <rect x="4" y="18" width="22" height="26" rx="3" fill={p.light} />
      <path d="M6 18 L6 -2 L24 -12 L24 18 Z" fill="#C2304A" />
    </g>
    <g transform="translate(246 128)">
      <circle r="32" fill={p.light} />
      <circle r="24" fill={p.accent} opacity={0.75} />
      <circle cx="-8" cy="-8" r="7" fill="#fff" opacity={0.4} />
    </g>
  </>
);

const epilation: Scene = (p, id) => (
  <>
    {/* спа: свеча, капля воска, листья */}
    <g transform="translate(120 70)">
      <rect x="0" y="30" width="56" height="70" rx="10" fill={`url(#${id}m)`} />
      <ellipse cx="28" cy="30" rx="28" ry="8" fill={p.light} />
      <path d="M28 4 C36 14 34 24 28 26 C22 24 20 14 28 4 Z" fill="#F2C14E" />
      <rect x="6" y="40" width="6" height="52" rx="3" fill="#fff" opacity={0.35} />
    </g>
    <path d="M206 140 C206 108 236 90 262 92 C262 120 240 142 206 140 Z" fill={p.main} />
    <path d="M208 138 C224 124 238 112 256 98" stroke={p.ink} strokeOpacity={0.3} strokeWidth={2} fill="none" />
    <path d="M76 150 C70 124 86 104 106 100 C110 124 96 144 76 150 Z" fill={p.light} opacity={0.85} />
    <path d="M220 54 Q232 70 220 78 Q208 70 220 54 Z" fill={p.light} />
  </>
);

const SCENES: Record<Category, Scene> = { tattoo, barber, nails, hair, brows, piercing, face, makeup, epilation };

export function Cover({ theme, seed, variant = 0 }: { theme: Category; seed: string; variant?: number }) {
  const uid = useId().replace(/:/g, '');
  const p = PALETTES[(hashString(seed) + variant * 3) % PALETTES.length];
  const h = hashString(seed + variant);
  // композиция: зеркально / сдвиг / масштаб — чтобы обложки отличались
  const mirror = h % 2 === 1;
  const dx = (h % 5) * 6 - 12;
  const scale = 0.92 + ((h >> 3) % 3) * 0.05;
  const circles = [0, 1, 2].map((k) => ({ x: ((h >>> (k * 4)) % 280) + 20, y: ((h >>> (k * 4 + 2)) % 160) + 20, r: 26 + ((h >>> k) % 30) }));
  return (
    <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      <defs>
        <linearGradient id={`${uid}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={p.bg[0]} />
          <stop offset="1" stopColor={p.bg[1]} />
        </linearGradient>
        <linearGradient id={`${uid}m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={p.main} />
          <stop offset="1" stopColor={p.accent} />
        </linearGradient>
        <radialGradient id={`${uid}glow`} cx="0.75" cy="0.2" r="0.7">
          <stop offset="0" stopColor="#fff" stopOpacity={0.28} />
          <stop offset="1" stopColor="#fff" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${uid}bg)`} />
      {circles.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r} fill="#fff" opacity={0.05 + i * 0.02} />)}
      <rect width="320" height="200" fill={`url(#${uid}glow)`} />
      <g transform={`translate(${160 + dx} 100) scale(${mirror ? -scale : scale} ${scale}) translate(-160 -100)`}>{SCENES[theme](p, uid)}</g>
    </svg>
  );
}
