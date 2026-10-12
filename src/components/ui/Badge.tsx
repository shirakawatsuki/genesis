import type { HTMLAttributes } from 'react';
import s from './Badge.module.css';
import { cx } from '@/lib/cx';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'dark' | 'glass' | 'gradient';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  dot?: boolean;
}

export function Badge({ tone = 'neutral', dot, className, ...rest }: BadgeProps) {
  return <span className={cx(s.badge, s[tone], dot && s.dot, className)} {...rest} />;
}
