import { useEffect, useState } from 'react';
import { MasterAvatar } from '@/components/cards/MasterAvatar';
import { localize as l } from '@/lib/locale';
import { useCityPath } from '@/hooks/useCity';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { useCityMatch } from '@/hooks/useCityMatch';
import { useEntityTitle } from '@/hooks/useDocumentMeta';
import { Page } from '@/components/layout/Page';
import { Badge, Button, Card, Chip, EmptyState, ErrorState, Icon, PhotoBox, Rail, RailArrows, Rating, Select, useRail } from '@/components/ui';
import type { TattooStyle } from '@/types';
import { FavoriteButton } from '@/components/cards/FavoriteButton';
import { ServiceRow } from '@/components/cards/ServiceRow';
import { Reviews } from '@/components/cards/Reviews';
import { MiniMap } from '@/components/map/MiniMap';
import { TwoGisLinks } from '@/components/cards/TwoGisLinks';
import { CategoryIcon } from '@/components/icons';
import { SlotPicker } from '@/components/booking/SlotPicker';
import { DetailSkeleton, useShare } from './SalonPage';
import { formatDuration, formatPrice, formatServicePrice } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import s from './Detail.module.css';

export default function MasterPage() {
  const { id = '' } = useParams();
  const { t, plural } = useT();
  const share = useShare();
  const cp = useCityPath();
  const navigate = useNavigate();
  const res = useAsync(() => api.masters.get(id), [id]);
  const [serviceId, setServiceId] = useState('');
  const [style, setStyle] = useState<TattooStyle | 'all'>('all');
  const portfolioRail = useRail();
  useCityMatch(res.data?.master.city);
  useEntityTitle(res.data?.master.name);

  useEffect(() => {
    const list = res.data?.services;
    if (list?.length && !list.some((x) => x.id === serviceId)) {
      setServiceId([...list].sort((a, b) => a.duration_min - b.duration_min)[0].id);
    }
  }, [res.data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (res.error) {
    return (
      <Page>
        <div className="wrap">
          {res.error.status === 404 ? (
            <EmptyState icon="user" title={t('master.notFound')} text={res.error.detail} actions={<Button to={cp('/catalog')} variant="dark">{t('notfound.catalog')}</Button>} />
          ) : (
            <ErrorState message={res.error.detail} onRetry={res.reload} />
          )}
        </div>
      </Page>
    );
  }
  if (res.loading || !res.data) return <DetailSkeleton />;

  const { master, salon, services } = res.data;
  const bookHref = `/${master.city}/book?master_id=${master.id}${salon ? `&salon_id=${salon.id}` : ''}`;
  const lat = master.lat ?? salon?.lat;
  const lng = master.lng ?? salon?.lng;
  const address = master.address ?? salon?.address ?? '';
  const district = master.district ?? salon?.district;
  const minPrice = services.length ? Math.min(...services.map((x) => x.price)) : 0;

  return (
    <Page>
      <div className="wrap">
        <div className={s.mhero}>
          <MasterAvatar master={master} size={132} />
          <div>
            <div className={s.badges}>
              {master.salon_id ? <Badge tone="accent">{t('common.salon')}</Badge> : <Badge tone="dark">{t('common.private')}</Badge>}
              {master.home_visit && <Badge tone="gradient">{t('common.homeVisit')}</Badge>}
              {master.categories.map((c) => <Badge key={c}><CategoryIcon category={c} size={13} strokeWidth={2} />{t(`cat.${c}` as TKey)}</Badge>)}
              {master.styles.map((st) => <Badge key={st} tone="accent">{t(`style.${st}` as TKey)}</Badge>)}
            </div>
            <h1>{master.name}</h1>
            <div className={s.role}>{l(master.role)} · {t('common.experience', { n: plural(master.experience_years, 'plural.years') })}</div>
            <div className={s.metaRow} style={{ marginTop: 10 }}>
              <Rating value={master.rating} count={master.reviews_count} />
              {salon && (
                <span>
                  <Icon name="briefcase" size={15} /> {t('master.inSalon')}&nbsp;<Link to={`/${salon.city}/salon/${salon.id}`} style={{ color: 'var(--accent-dark)', fontWeight: 700 }}>{salon.name}</Link>
                </span>
              )}
              {district && <span><Icon name="pin" size={15} /> {t(`district.${district}` as TKey)}</span>}
            </div>
            <div className={s.headActions} style={{ marginTop: 16 }}>
              <Button to={bookHref} className={s.bookBtn}>{t('salon.book')}</Button>
              <FavoriteButton kind="master" id={master.id} name={master.name} onPhoto={false} />
              <Button variant="secondary" iconOnly aria-label={t('common.share')} onClick={() => share(master.name)}><Icon name="share" /></Button>
            </div>
          </div>
        </div>

        <div className={s.layout}>
          <div className={s.main}>
            <section aria-labelledby="h-slots">
              <h2 id="h-slots">{t('master.slots')}</h2>
              <Card variant="white">
                <div className={s.slotTools}>
                  <Select label={t('master.slotsFor')} value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                    {services.map((x) => (
                      <option key={x.id} value={x.id}>{l(x.name)} · {formatDuration(x.duration_min, t)} · {formatServicePrice(x, t)}</option>
                    ))}
                  </Select>
                </div>
                {serviceId && (
                  <SlotPicker
                    serviceId={serviceId}
                    masterId={master.id}
                    value={null}
                    days={10}
                    onChange={(slot) => navigate(`${bookHref}&service_id=${serviceId}&starts_at=${encodeURIComponent(slot.starts_at)}`)}
                  />
                )}
              </Card>
            </section>

            <section aria-labelledby="h-portfolio">
              <div className={s.secHead}>
                <h2 id="h-portfolio">{t('master.portfolio')}</h2>
                <RailArrows rail={portfolioRail} label={t('master.portfolio')} />
              </div>
              {master.styles.length > 0 && (
                <div className={s.styleChips} role="group" aria-label={t('style.label')}>
                  <Chip selected={style === 'all'} onClick={() => setStyle('all')}>{t('style.all')}</Chip>
                  {master.styles.map((st) => (
                    <Chip key={st} selected={style === st} onClick={() => setStyle(st)} count={master.portfolio.filter((p) => p.style === st).length}>
                      {t(`style.${st}` as TKey)}
                    </Chip>
                  ))}
                </div>
              )}
              <Rail rail={portfolioRail} label={t('master.portfolio')} className={s.portfolioRail}>
                {master.portfolio
                  .filter((p) => style === 'all' || p.style === style)
                  .map((p) => (
                    <li key={p.id} className={s.portfolioItem}>
                      <PhotoBox photo={p.style ? { ...p, caption: { ru: t(`style.${p.style}` as TKey), kk: t(`style.${p.style}` as TKey), en: t(`style.${p.style}` as TKey) } } : p} name={master.name} ratio="1 / 1" showInitials={false} cover={{ theme: master.categories[0], seed: p.id }} />
                    </li>
                  ))}
              </Rail>
            </section>

            <section aria-labelledby="h-msvc">
              <h2 id="h-msvc">{t('master.services')}</h2>
              <ul style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {services.map((svc) => <ServiceRow key={svc.id} service={svc} bookHref={`${bookHref}&service_id=${svc.id}`} />)}
              </ul>
            </section>

            <section aria-labelledby="h-mrev">
              <h2 id="h-mrev">{t('salon.reviews')}</h2>
              <Reviews targetType="master" targetId={master.id} />
            </section>
          </div>

          <aside className={s.aside}>
            <Card variant="white">
              <h3>{t('master.about')}</h3>
              <p className={s.desc} style={{ fontSize: 14.5 }}>{l(master.bio)}</p>
              {master.home_visit && <p className={s.infoRow} style={{ marginTop: 12 }}><Icon name="car" size={16} /> {t('master.homeVisitText')}</p>}
            </Card>
            {lat !== undefined && lng !== undefined && (
              <Card variant="white">
                <h3>{salon ? t('salon.address') : t('master.privatePlace')}</h3>
                <MiniMap marker={{ id: master.id, lat, lng, label: (salon?.rating ?? master.rating).toFixed(1), title: salon?.name ?? master.name, variant: salon ? 'salon' : 'private' }} ariaLabel={`${t('salon.address')}: ${address}`} />
                <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
                  <div className={s.infoRow}><Icon name="pin" size={16} /> <span>{address}</span></div>
                  {master.phone && <div className={s.infoRow}><Icon name="phone" size={16} /> <a href={`tel:${master.phone}`}>{displayPhone(master.phone)}</a></div>}
                  <TwoGisLinks variant="buttons" city={master.city} lat={lat} lng={lng} name={salon?.name ?? master.name} />
                </div>
              </Card>
            )}
            <Card variant="white">
              <h3>{t('master.workDays')}</h3>
              <div className={s.amen}>
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <Badge key={d} tone={master.working_days.includes(d) ? 'accent' : 'neutral'} style={master.working_days.includes(d) ? undefined : { textDecoration: 'line-through' }} aria-label={`${t(`weekday.short.${d}` as TKey)}: ${master.working_days.includes(d) ? master.working_hours.start + '–' + master.working_hours.end : t('master.dayOff')}`}>
                    {t(`weekday.short.${d}` as TKey)}
                  </Badge>
                ))}
              </div>
              <p className={s.infoRow} style={{ marginTop: 10 }}><Icon name="clock" size={16} /> {master.working_hours.start} — {master.working_hours.end}</p>
            </Card>
          </aside>
        </div>
      </div>

      <div className={s.stickyBook}>
        <div>
          <b>{master.name}</b>
          {t('card.priceFrom', { price: formatPrice(minPrice) })}
        </div>
        <Button to={bookHref}>{t('card.book')}</Button>
      </div>
    </Page>
  );
}
