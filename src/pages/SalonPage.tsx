import { useMemo, useState } from 'react';
import { localize as l } from '@/lib/locale';
import { useCityPath } from '@/hooks/useCity';
import { useParams } from 'react-router-dom';
import { api } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { useCityMatch } from '@/hooks/useCityMatch';
import { useEntityTitle } from '@/hooks/useDocumentMeta';
import { Page } from '@/components/layout/Page';
import { Badge, Button, Card, EmptyState, ErrorState, Icon, PhotoBox, Rating, Skeleton, Tabs, TabPanel, useToast } from '@/components/ui';
import { FavoriteButton } from '@/components/cards/FavoriteButton';
import { ServiceRow } from '@/components/cards/ServiceRow';
import { MasterCard } from '@/components/cards/MasterCard';
import { Reviews } from '@/components/cards/Reviews';
import { WorkingHours } from '@/components/cards/WorkingHours';
import { MiniMap } from '@/components/map/MiniMap';
import { TwoGisLinks } from '@/components/cards/TwoGisLinks';
import { CategoryIcon } from '@/components/icons';
import { nowAlmaty, weekdayOf, hhmmToMin } from '@/lib/dates';
import { displayPhone } from '@/lib/phone';
import { formatPrice } from '@/lib/format';
import type { Category, Salon } from '@/types';
import s from './Detail.module.css';

export function useShare() {
  const toast = useToast();
  const { t } = useT();
  return async (title: string) => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.show(t('common.linkCopied'), 'success');
    } catch {
      /* пользователь закрыл диалог */
    }
  };
}

export function openStatus(salon: Pick<Salon, 'working_hours'>) {
  const now = nowAlmaty();
  const h = salon.working_hours[String(weekdayOf(now.date)) as keyof Salon['working_hours']];
  if (!h) return null;
  const open = now.minutes >= hhmmToMin(h.start) && now.minutes < hhmmToMin(h.end);
  return open ? h.end : null;
}

export default function SalonPage() {
  const { id = '' } = useParams();
  const { t, plural } = useT();
  const share = useShare();
  const cp = useCityPath();
  const res = useAsync(() => api.salons.get(id), [id]);
  const slots = useAsync(async () => {
    if (!res.data) return new Map<string, Awaited<ReturnType<typeof api.slots.nearest>>>();
    const pairs = await Promise.all(res.data.masters.map(async (m) => [m.id, await api.slots.nearest({ master_id: m.id })] as const));
    return new Map(pairs);
  }, [res.data]);
  const [tab, setTab] = useState<'all' | Category>('all');
  useCityMatch(res.data?.salon.city);
  useEntityTitle(res.data?.salon.name);

  const cats = useMemo(() => Array.from(new Set(res.data?.services.map((x) => x.category) ?? [])), [res.data]);

  if (res.error) {
    return (
      <Page>
        <div className="wrap">
          {res.error.status === 404 ? (
            <EmptyState icon="search" title={t('salon.notFound')} text={res.error.detail} actions={<Button to={cp('/catalog')} variant="dark">{t('notfound.catalog')}</Button>} />
          ) : (
            <ErrorState message={res.error.detail} onRetry={res.reload} />
          )}
        </div>
      </Page>
    );
  }

  if (res.loading || !res.data) return <DetailSkeleton />;

  const { salon, masters, services } = res.data;
  const shown = tab === 'all' ? services : services.filter((x) => x.category === tab);
  const openUntil = openStatus(salon);
  const bookHref = `/${salon.city}/book?salon_id=${salon.id}`;

  return (
    <Page>
      <div className="wrap">
        <div className={s.gallery} aria-label={t('salon.gallery')} role="group">
          {salon.photos.map((p, i) => (
            <PhotoBox key={p.id} photo={p} name={salon.name} height="100%" cover={{ theme: salon.categories[i % salon.categories.length], seed: salon.id, variant: i }} />
          ))}
        </div>

        <div className={s.head}>
          <div>
            <div className={s.badges}>
              {salon.categories.map((c) => <Badge key={c} tone="accent"><CategoryIcon category={c} size={13} strokeWidth={2} />{t(`cat.${c}` as TKey)}</Badge>)}
              <Badge tone="dark">{t('card.priceFrom', { price: formatPrice(salon.min_price) })}</Badge>
            </div>
            <h1>{salon.name}</h1>
            <div className={s.metaRow}>
              <Rating value={salon.rating} count={salon.reviews_count} />
              <span><Icon name="pin" size={15} /> {t(`district.${salon.district}` as TKey)} {t('district.suffix')}, {salon.address}</span>
              <span className={openUntil ? s.open : s.closed}><Icon name="clock" size={15} /> {openUntil ? t('salon.openNow', { time: openUntil }) : t('salon.closedNow')}</span>
            </div>
          </div>
          <div className={s.headActions}>
            <Button variant="secondary" iconOnly aria-label={t('common.share')} onClick={() => share(salon.name)}><Icon name="share" /></Button>
            <FavoriteButton kind="salon" id={salon.id} name={salon.name} onPhoto={false} />
            <Button to={bookHref} className={s.bookBtn} size="lg">{t('salon.book')}</Button>
          </div>
        </div>

        <div className={s.layout}>
          <div className={s.main}>
            <nav className={s.anchors} aria-label={salon.name}>
              <a href="#services">{t('salon.services')}</a>
              <a href="#masters">{t('salon.masters')}</a>
              <a href="#reviews">{t('salon.reviews')}</a>
              <a href="#about">{t('salon.about')}</a>
            </nav>

            <section id="services" aria-labelledby="h-services">
              <h2 id="h-services">{t('salon.services')}</h2>
              {cats.length > 1 && (
                <div className={s.tabs}>
                  <Tabs
                    aria-label={t('salon.services')}
                    idPrefix="svc"
                    withPanels
                    value={tab}
                    onChange={setTab}
                    items={[{ value: 'all' as const, label: t('common.all') }, ...cats.map((c) => ({ value: c, label: <><CategoryIcon category={c} size={16} />{t(`cat.${c}` as TKey)}</> }))]}
                  />
                </div>
              )}
              <TabPanel idPrefix="svc" value={tab}>
                <ul className="svcList" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {shown.map((svc) => <ServiceRow key={svc.id} service={svc} bookHref={`${bookHref}&service_id=${svc.id}`} />)}
                </ul>
              </TabPanel>
            </section>

            <section id="masters" aria-labelledby="h-masters">
              <h2 id="h-masters">{t('salon.masters')} <span className="muted" style={{ fontSize: 16 }}>· {plural(masters.length, 'plural.masters')}</span></h2>
              <ul className={s.masters}>
                {masters.map((m) => (
                  <li key={m.id}>
                    <MasterCard master={m} salon={salon} showSlot slot={slots.data?.get(m.id) ?? null} bookHref={`${bookHref}&master_id=${m.id}`} />
                  </li>
                ))}
              </ul>
            </section>

            <section id="reviews" aria-labelledby="h-reviews">
              <h2 id="h-reviews">{t('salon.reviews')}</h2>
              <Reviews targetType="salon" targetId={salon.id} />
            </section>

            <section id="about" aria-labelledby="h-about">
              <h2 id="h-about">{t('salon.about')}</h2>
              <p className={s.desc}>{l(salon.description)}</p>
            </section>
          </div>

          <aside className={s.aside}>
            <Card variant="white">
              <h3>{t('salon.address')}</h3>
              <MiniMap marker={{ id: salon.id, lat: salon.lat, lng: salon.lng, label: salon.rating.toFixed(1), title: salon.name, variant: 'salon' }} ariaLabel={`${t('salon.address')}: ${salon.address}`} />
              <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
                <div className={s.infoRow}><Icon name="pin" size={16} /> <span>{salon.address}, {t(`district.${salon.district}` as TKey)} {t('district.suffix')}</span></div>
                <div className={s.infoRow}><Icon name="phone" size={16} /> <a href={`tel:${salon.phone}`}>{displayPhone(salon.phone)}</a></div>
                <TwoGisLinks variant="buttons" city={salon.city} lat={salon.lat} lng={salon.lng} name={salon.name} />
                <Button variant="link" to={`/${salon.city}/map?district=${salon.district}`}>{t('salon.onMap')} →</Button>
              </div>
            </Card>
            <Card variant="white">
              <h3>{t('salon.hours')}</h3>
              <WorkingHours hours={salon.working_hours} />
            </Card>
            {salon.amenities.length > 0 && (
              <Card variant="white">
                <h3>{t('salon.amenities')}</h3>
                <div className={s.amen}>{salon.amenities.map((a) => <Badge key={a.ru}>{l(a)}</Badge>)}</div>
              </Card>
            )}
          </aside>
        </div>
      </div>

      <div className={s.stickyBook}>
        <div>
          <b>{salon.name}</b>
          {t('card.priceFrom', { price: formatPrice(salon.min_price) })}
        </div>
        <Button to={bookHref}>{t('card.book')}</Button>
      </div>
    </Page>
  );
}

export function DetailSkeleton() {
  return (
    <Page>
      <div className="wrap" aria-busy="true">
        <Skeleton h={360} r={24} />
        <Skeleton h={18} w={180} style={{ marginTop: 28 }} />
        <Skeleton h={44} w="50%" style={{ marginTop: 14 }} />
        <Skeleton h={16} w="40%" style={{ marginTop: 14 }} />
        <div style={{ display: 'grid', gap: 10, marginTop: 40 }}>
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={78} r={12} />)}
        </div>
      </div>
    </Page>
  );
}
