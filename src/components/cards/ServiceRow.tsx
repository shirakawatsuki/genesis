import type { Service } from '@/types';
import { localize as l } from '@/lib/locale';
import { useT } from '@/i18n';
import { Badge, Button, Icon } from '@/components/ui';
import { formatDuration, formatPrice, formatServicePrice } from '@/lib/format';
import s from './detail.module.css';

export function ServiceRow({ service, bookHref, showDescription = true }: { service: Service; bookHref: string; showDescription?: boolean }) {
  const { t } = useT();
  return (
    <li className={s.svc}>
      <div className={s.svcInfo}>
        <h4>{l(service.name)}</h4>
        <div className={s.svcMeta}>
          <span><Icon name="clock" size={14} /> {formatDuration(service.duration_min, t)}</span>
          {service.prepay_amount > 0 ? (
            <Badge tone="accent">{t('salon.prepay', { amount: formatPrice(service.prepay_amount) })}</Badge>
          ) : (
            <Badge>{t('salon.noPrepay')}</Badge>
          )}
          {service.requires_consultation && <Badge tone="dark">{t('svc.consultFirst')}</Badge>}
          {service.min_age && <Badge>{t('svc.age18')}</Badge>}
        </div>
        {showDescription && l(service.description) && <p className={s.svcDesc}>{l(service.description)}</p>}
      </div>
      <div className={s.svcSide}>
        <span className={s.svcPrice}>{formatServicePrice(service, t)}</span>
        <Button size="sm" variant="dark" to={bookHref} aria-label={t('salon.bookService', { name: l(service.name) })}>
          {t('card.book')}
        </Button>
      </div>
    </li>
  );
}
