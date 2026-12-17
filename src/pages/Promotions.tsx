import { api } from '@/api';
import type { Promotion } from '@/api/remote/promotions';
import { promoLabel } from '@/components/booking/PromoPicker';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { useCity, useCityPath } from '@/hooks/useCity';
import { Page } from '@/components/layout/Page';
import { Button, EmptyState, ErrorState, Icon, Skeleton } from '@/components/ui';
import { formatDate, formatPrice } from '@/lib/format';
import { localize as l } from '@/lib/locale';
import { discountOf } from '@/api/remote/promotions';
import s from './Promotions.module.css';

/** Действующие акции города: только настоящие, созданные салонами, мастерами и платформой. */
export default function PromotionsPage() {
  const { t } = useT();
  const { city } = useCity();
  const cp = useCityPath();
  const res = useAsync(() => api.promotions.list({ city }), [city]);
  return (
    <Page sand>
      <div className="wrap" style={{ paddingBottom: 48 }}>
        <h1 className={s.title}>{t('promo.pageTitle')}</h1>
        <p className="muted">{t('promo.pageText')}</p>
        {!api.promotions.available() ? (
          <EmptyState icon="sparkles" title={t('promo.demoTitle')} text={t('promo.demoText')} />
        ) : res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading || !res.data ? <Skeleton h={240} r={18} /> : res.data.items.length === 0 ? (
          <EmptyState icon="sparkles" title={t('promo.noneActive')} text={t('promo.noneActiveText')} actions={<Button to={cp('/catalog')} variant="dark">{t('nav.catalog')}</Button>} />
        ) : (
          <ul className={s.grid}>
            {res.data.items.map((p) => <PromoTile key={p.id} p={p} />)}
          </ul>
        )}
      </div>
    </Page>
  );
}

function PromoTile({ p }: { p: Promotion }) {
  const { t } = useT();
  const cp = useCityPath();
  const ownerHref = p.owner.kind === 'salon' ? cp(`/salon/${p.owner.id}`) : p.owner.kind === 'master' ? cp(`/master/${p.owner.id}`) : null;
  const q = p.owner.kind === 'salon' ? `salon_id=${p.owner.id}` : p.owner.kind === 'master' ? `master_id=${p.owner.id}` : null;
  const first = p.services[0];
  const bookHref = q ? cp(`/book?${q}${p.services.length === 1 && first ? `&service_id=${first.id}` : ''}&promo=${p.id}`) : cp('/catalog');
  return (
    <li className={s.tile}>
      <div className={s.top}>
        <span className={s.discount}>{promoLabel(p)}</span>
        <span className={s.owner}>{p.owner.kind === 'platform' ? t('promo.platform') : p.owner.name}</span>
      </div>
      <h2>{p.title}</h2>
      {p.description && <p className={s.desc}>{p.description}</p>}
      <ul className={s.meta}>
        <li><Icon name="calendar" size={16} /> {t('promo.visits', { from: formatDate(p.starts_on), to: formatDate(p.ends_on) })}{p.weekdays.length ? ` · ${t('promo.onlyDays', { days: p.weekdays.map((w) => t(`weekday.short.${w}` as TKey)).join(', ') })}` : ''}</li>
        <li><Icon name="scissors" size={16} /> {p.services.length ? p.services.map((x) => `${l(x.name)} — ${formatPrice(x.price - discountOf(p, x.price))}`).join(', ') : t(p.owner.kind === 'platform' ? 'promo.allPlatform' : 'promo.allServices')}</li>
        {p.remaining !== null && <li><Icon name="bolt" size={16} /> {t('promo.left', { n: p.remaining })}</li>}
      </ul>
      <div className={s.actions}>
        <Button to={bookHref} variant="dark">{t('promo.book')}</Button>
        {ownerHref && <Button to={ownerHref} variant="ghost">{t(p.owner.kind === 'salon' ? 'promo.toSalon' : 'promo.toMaster')}</Button>}
      </div>
    </li>
  );
}
