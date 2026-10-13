import type { SVGProps } from 'react';
import type { Category } from '@/types';
import { CATEGORY_ICONS } from './categoryIcons';

interface Props extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  category: Category;
  size?: number;
  /** толщина линии в px экрана — по умолчанию 1.75 при 24px, сохраняется при масштабировании */
  strokeWidth?: number;
}

/** Иконка категории в едином линейном стиле Genesis */
export function CategoryIcon({ category, size = 24, strokeWidth = 1.75, ...rest }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {CATEGORY_ICONS[category].map((s, i) =>
        s.t === 'path' ? (
          <path key={i} d={s.d} />
        ) : s.t === 'circle' ? (
          <circle key={i} cx={s.cx} cy={s.cy} r={s.r} />
        ) : (
          <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} />
        ),
      )}
    </svg>
  );
}

/* Именованные компоненты — для прямого импорта */
export const HairIcon = (p: Omit<Props, 'category'>) => <CategoryIcon category="hair" {...p} />;
export const NailsIcon = (p: Omit<Props, 'category'>) => <CategoryIcon category="nails" {...p} />;
export const BrowsIcon = (p: Omit<Props, 'category'>) => <CategoryIcon category="brows" {...p} />;
export const MakeupIcon = (p: Omit<Props, 'category'>) => <CategoryIcon category="makeup" {...p} />;
export const FaceIcon = (p: Omit<Props, 'category'>) => <CategoryIcon category="face" {...p} />;
export const EpilationIcon = (p: Omit<Props, 'category'>) => <CategoryIcon category="epilation" {...p} />;
export const BarberIcon = (p: Omit<Props, 'category'>) => <CategoryIcon category="barber" {...p} />;
export const TattooIcon = (p: Omit<Props, 'category'>) => <CategoryIcon category="tattoo" {...p} />;
export const PiercingIcon = (p: Omit<Props, 'category'>) => <CategoryIcon category="piercing" {...p} />;
