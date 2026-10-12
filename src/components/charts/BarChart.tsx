import { useEffect, useRef, useState } from 'react';
import s from './BarChart.module.css';
import { cx } from '@/lib/cx';

export interface BarDatum {
  key: string;
  /** короткая подпись по оси X */
  label: string;
  /** полная подпись для подсказки */
  title: string;
  value: number;
}

interface Props {
  data: BarDatum[];
  format: (v: number) => string;
  /** компактные подписи оси Y (1K, 2K…) */
  formatTick?: (v: number) => string;
  height?: number;
  color?: string;
  ariaLabel: string;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * p;
}

export function compactNumber(v: number): string {
  if (v >= 1_000_000) return `${+(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1000) return `${+(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K`;
  return String(v);
}

/**
 * Одна серия столбцов (спецификация dataviz: ≤24px, скругление 4px на конце данных,
 * волосяная сетка, зазор ≥2px между столбцами, подсказка при наведении). Цвет одной серии — без легенды.
 */
export function BarChart({ data, format, formatTick = compactNumber, height = 200, color = '#3560C4', ariaLabel }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  const padL = 36;
  const padB = 22;
  const padT = 8;
  const innerW = w - padL;
  const innerH = height - padB - padT;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const band = innerW / Math.max(1, data.length);
  const barW = Math.max(3, Math.min(24, band - 2));
  const labelEvery = Math.ceil(data.length / Math.max(1, Math.floor(innerW / 44)));
  const y = (v: number) => padT + innerH - (v / max) * innerH;

  const hovered = hover !== null ? data[hover] : null;

  return (
    <div ref={ref} className={s.wrap}>
      <svg className={cx(s.svg, hover !== null && s.dim)} width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {ticks.map((tv) => (
          <g key={tv}>
            <line className={tv === 0 ? s.base : s.grid} x1={padL} x2={w} y1={y(tv)} y2={y(tv)} />
            <text className={s.tick} x={padL - 6} y={y(tv) + 4} textAnchor="end">{formatTick(Math.round(tv))}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = padL + i * band + (band - barW) / 2;
          const top = y(d.value);
          const h = padT + innerH - top;
          const r = Math.min(4, barW / 2, h);
          const path = h <= 0 ? '' : `M${x},${padT + innerH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${padT + innerH} Z`;
          return (
            <g key={d.key}>
              {path && <path className={cx(s.bar, hover === i && s.active)} d={path} style={{ ['--bar' as string]: color }} />}
              {i % labelEvery === 0 && <text className={s.tick} x={padL + i * band + band / 2} y={height - 6} textAnchor="middle">{d.label}</text>}
              <rect className={s.hit} x={padL + i * band} y={padT} width={band} height={innerH} onMouseEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {hovered && hover !== null && (
        <div className={s.tip} style={{ left: Math.min(w - 70, Math.max(70, padL + hover * band + band / 2)), top: y(hovered.value) }} role="status">
          {format(hovered.value)}
          <span>{hovered.title}</span>
        </div>
      )}
    </div>
  );
}
