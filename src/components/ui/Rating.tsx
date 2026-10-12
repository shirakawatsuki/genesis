import s from './Rating.module.css';
import { cx } from '@/lib/cx';
import { Icon } from './Icon';
import { useT } from '@/i18n';

interface RatingProps {
  value: number;
  count?: number;
  onDark?: boolean;
  className?: string;
}

export function Rating({ value, count, onDark, className }: RatingProps) {
  const { t, plural } = useT();
  return (
    <span className={cx(s.rating, onDark && s.onDark, className)} role="img" aria-label={t('rating.aria', { value: value.toFixed(1) })}>
      <Icon name="star" size={15} filled />
      <span aria-hidden="true">{value.toFixed(1)}</span>
      {count !== undefined && <span className={s.count} aria-hidden="true">· {plural(count, 'plural.reviews')}</span>}
    </span>
  );
}

export function Stars({ value, size = 15 }: { value: number; size?: number }) {
  const { t } = useT();
  return (
    <span className={s.stars} role="img" aria-label={t('rating.aria', { value: String(value) })}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" size={size} filled className={i > Math.round(value) ? s.off : undefined} />
      ))}
    </span>
  );
}
