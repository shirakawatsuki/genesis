import type { ButtonHTMLAttributes, ReactNode } from 'react';
import s from './Chip.module.css';
import { cx } from '@/lib/cx';
import { Icon } from './Icon';

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  dark?: boolean;
  count?: number;
  removable?: boolean;
  icon?: ReactNode;
}

export function Chip({ selected, dark, count, removable, icon, className, children, ...rest }: ChipProps) {
  return (
    <button type="button" aria-pressed={removable ? undefined : !!selected} className={cx(s.chip, dark && s.dark, removable && s.active, className)} {...rest}>
      {icon}
      {children}
      {count !== undefined && <span className={s.count}>{count}</span>}
      {removable && (
        <span className={s.remove}>
          <Icon name="x" size={14} />
        </span>
      )}
    </button>
  );
}
