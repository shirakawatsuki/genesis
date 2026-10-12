import type { ReactNode } from 'react';
import s from './Switch.module.css';
import { cx } from '@/lib/cx';

interface SwitchProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  before?: ReactNode;
  dark?: boolean;
  className?: string;
  'aria-label'?: string;
}

export function Switch({ checked, onChange, label, before, dark, className, ...aria }: SwitchProps) {
  return (
    <button type="button" role="switch" aria-checked={checked} className={cx(s.wrap, dark && s.dark, className)} onClick={() => onChange(!checked)} {...aria}>
      {before}
      <span className={s.track} aria-hidden="true" />
      {label}
    </button>
  );
}
