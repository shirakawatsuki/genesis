import type { CSSProperties, ReactNode } from 'react';
import s from './Feedback.module.css';
import { cx } from '@/lib/cx';
import { Icon, type IconName } from './Icon';
import { Button } from './Button';
import { useT } from '@/i18n';

export function Skeleton({ w = '100%', h = 16, r, className, style }: { w?: number | string; h?: number | string; r?: number; className?: string; style?: CSSProperties }) {
  return <span className={cx(s.skeleton, className)} style={{ width: w, height: h, borderRadius: r, ...style }} aria-hidden="true" />;
}

interface StateProps {
  icon?: IconName;
  title: ReactNode;
  text?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function EmptyState({ icon = 'search', title, text, actions, className }: StateProps) {
  return (
    <div className={cx(s.state, className)} role="status">
      <div className={s.stateIcon}>
        <Icon name={icon} size={28} />
      </div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {actions && <div className={s.actions}>{actions}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, className }: { message?: string; onRetry?: () => void; className?: string }) {
  const { t } = useT();
  return (
    <div className={cx(s.state, s.error, className)} role="alert">
      <div className={s.stateIcon}>
        <Icon name="alert" size={28} />
      </div>
      <h3>{t('error.title')}</h3>
      <p>{message ?? t('error.generic')}</p>
      {onRetry && (
        <div className={s.actions}>
          <Button variant="dark" onClick={onRetry} leading={<Icon name="refresh" size={16} />}>
            {t('common.retry')}
          </Button>
        </div>
      )}
    </div>
  );
}

export function InlineError({ children }: { children: ReactNode }) {
  return (
    <div className={s.inlineError} role="alert">
      <Icon name="alert" size={18} />
      <span>{children}</span>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  const { t } = useT();
  return <div className={s.spinner} role="status" aria-label={label ?? t('common.loading')} />;
}
