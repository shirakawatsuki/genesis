import type { Service } from '@/types';
import { useT } from '@/i18n';
import { Badge, Button, Icon } from '@/components/ui';
import { formatDuration, formatPrice } from '@/lib/format';
import s from './detail.module.css';

export function ServiceRow({ service, bookHref, showDescription = true }: { service: Service; bookHref: string; showDescription?: boolean }) {
  const { t } = useT();
  return (
    <li className={s.svc}>
      <div className={s.svcInfo}>
        <h4>{service.name}</h4>
        <div className={s.svcMeta}>
          <span><Icon name="clock" size={14} /> {formatDuration(service.duration_min, t)}</span>
          {service.prepay_amount > 0 ? (
            <Badge tone="accent">{t('salon.prepay', { amount: formatPrice(service.prepay_amount) })}</Badge>
          ) : (
            <Badge>{t('salon.noPrepay')}</Badge>
          )}
        </div>
        {showDescription && service.description && <p className={s.svcDesc}>{service.description}</p>}
      </div>
      <div className={s.svcSide}>
        <span className={s.svcPrice}>{formatPrice(service.price)}</span>
        <Button size="sm" variant="dark" to={bookHref} aria-label={t('salon.bookService', { name: service.name })}>
          {t('card.book')}
        </Button>
      </div>
    </li>
  );
}
