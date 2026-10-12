import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import s from './Button.module.css';
import { cx } from '@/lib/cx';

export type ButtonVariant = 'primary' | 'dark' | 'secondary' | 'outline' | 'ghost' | 'glass' | 'danger' | 'link';

interface BaseProps {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  loading?: boolean;
  iconOnly?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  className?: string;
  children?: ReactNode;
}

type ButtonProps = BaseProps & ButtonHTMLAttributes<HTMLButtonElement> & { to?: undefined };
type LinkProps = BaseProps & { to: string; 'aria-label'?: string; onClick?: () => void; state?: unknown };

function classes(p: BaseProps) {
  return cx(s.btn, s[p.variant ?? 'primary'], p.size && p.size !== 'md' && s[p.size], p.block && s.block, p.iconOnly && s.iconOnly, p.className);
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps | LinkProps>(function Button(props, ref) {
  const { variant, size, block, loading, iconOnly, leading, trailing, className, children, ...rest } = props;
  const cls = classes({ variant, size, block, iconOnly, className });
  const content = (
    <>
      {loading ? <span className={s.spinner} aria-hidden="true" /> : leading}
      {children}
      {trailing}
    </>
  );
  if ('to' in rest && rest.to !== undefined) {
    const { to, state, ...linkRest } = rest as LinkProps;
    return (
      <Link to={to} state={state} className={cls} {...linkRest}>
        {content}
      </Link>
    );
  }
  const btnRest = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button ref={ref} type={btnRest.type ?? 'button'} className={cls} aria-busy={loading || undefined} {...btnRest} disabled={btnRest.disabled || loading}>
      {content}
    </button>
  );
});
