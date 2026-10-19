import type { CSSProperties } from 'react';
import { NailArt } from './NailArt';
import { Cover } from './Cover';
import s from './Visual.module.css';
import { cx } from '@/lib/cx';
import type { Category, Photo } from '@/types';
import { localize } from '@/lib/locale';

export function initials(name: string): string {
  return name
    .replace(/[«»"']/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

function gradientCss([a, b]: [string, string], angle = 135) {
  return `linear-gradient(${angle}deg, ${a}, ${b})`;
}

const FALLBACK: Array<[string, string]> = [
  ['#3E7BFA', '#7C5CFF'],
  ['#4A5D89', '#1E2A47'],
  ['#D98BA6', '#7C5CFF'],
  ['#2BA6A0', '#3E7BFA'],
  ['#E6A06C', '#C2577A'],
  ['#6C7FD8', '#33456C'],
];

export function gradientFor(seed: string): [string, string] {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return FALLBACK[h % FALLBACK.length];
}

export function Avatar({ name, size = 40, gradient, className }: { name: string; size?: number; gradient?: [string, string]; className?: string }) {
  const g = gradient ?? gradientFor(name);
  return (
    <span className={cx(s.avatar, className)} style={{ width: size, height: size, fontSize: size * 0.38, background: gradientCss(g) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

interface PhotoProps {
  photo?: Photo;
  name: string;
  ratio?: string;
  height?: number | string;
  showInitials?: boolean;
  className?: string;
  style?: CSSProperties;
  rounded?: number | string;
  /** не показывать подпись поверх (маленькие превью); она остаётся в aria-label */
  hideCaption?: boolean;
  /** иллюстрация-обложка по теме салона, если нет загруженного фото */
  cover?: { theme: Category; seed: string; variant?: number };
}

/** Градиентная заглушка фото. Если у фото появится url (после бэкенда) — покажет картинку. */
export function PhotoBox({ photo, name, ratio = '4 / 3', height, showInitials = true, className, style, rounded, hideCaption, cover }: PhotoProps) {
  const g = photo?.gradient ?? gradientFor(name);
  const caption = localize(photo?.caption);
  return (
    <div
      className={cx(s.photo, s.pattern, className)}
      style={{ background: gradientCss(g, 145), aspectRatio: height ? undefined : ratio, height, borderRadius: rounded, ...style }}
      role="img"
      aria-label={caption ? `${name}: ${caption}` : name}
    >
      {photo?.url && <img src={photo.url} alt="" loading="lazy" />}
      {!photo?.url && photo?.nail && <NailArt look={photo.nail} />}
      {!photo?.url && !photo?.nail && cover && <Cover theme={cover.theme} seed={cover.seed} variant={cover.variant} />}
      {showInitials && !photo?.url && !photo?.nail && !cover && <span className={s.photoInitials}>{initials(name)}</span>}
      {caption && !hideCaption && <span className={s.photoCaption}>{caption}</span>}
    </div>
  );
}
