import type { HTMLAttributes } from 'react';
import s from './Card.module.css';
import { cx } from '@/lib/cx';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'sand' | 'white' | 'glass';
  featured?: boolean;
  interactive?: boolean;
  padded?: boolean;
  as?: 'div' | 'article' | 'section';
}

export function Card({ variant = 'default', featured, interactive, padded = true, as: Tag = 'div', className, ...rest }: CardProps) {
  return (
    <Tag
      className={cx(s.card, variant !== 'default' && s[variant], featured && s.featured, interactive && s.interactive, padded && s.pad, className)}
      {...rest}
    />
  );
}
