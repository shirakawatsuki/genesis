import { useMemo, useState, type FormEvent } from 'react';
import { useCity, useCityPath } from '@/hooks/useCity';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { Section, SectionHead } from '@/components/layout/Page';
import { CityPrompt } from '@/components/layout/CityPrompt';
import { CategoryIcon } from '@/components/icons';
import { CATEGORY_PHOTOS } from '@/data/categoryPhotos';
import { Button, Card, Chip, DateField, ErrorState, Icon, Input, Rail, RailArrows, Select, Skeleton, useRail, type IconName } from '@/components/ui';
import { ProviderCard, ProviderCardSkeleton, providerBookHref, providerHref } from '@/components/cards/ProviderCard';
import { MasterCard, MasterCardSkeleton } from '@/components/cards/MasterCard';
import { parseIso, todayKey, minToHHMM } from '@/lib/dates';
import { formatDayLabel } from '@/lib/format';
import { toSearchParams } from '@/lib/filters';
import type { District, SearchItem } from '@/types';
import s from './Home.module.css';

export default function Home() {
  const { t, plural } = useT();
  const navigate = useNavigate();
  const cp = useCityPath();
  const { city } = useCity();
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState('');
  const [date, setDate] = useState('');

  const all = useAsync(() => api.search.list({ city }), [city]);
  const masters = useAsync(() => api.masters.list({ city, sort: 'rating' }), [city]);
  const items = useMemo(() => all.data?.items ?? [], [all.data]);

  const today = todayKey();
  const todayItems = useMemo(() => {
    const withSlot = items.filter((i) => i.nearest_slot).sort((a, b) => a.nearest_slot!.starts_at.localeCompare(b.nearest_slot!.starts_at));
    const onlyToday = withSlot.filter((i) => i.nearest_slot!.starts_at.startsWith(today));
    // «Свободно сегодня» — только если в ленте исключительно сегодняшние окна; иначе «Ближайшие свободные окна»
    const todayOnly = onlyToday.length >= 3;
    return { list: (todayOnly ? onlyToday : withSlot).slice(0, 8), hasToday: todayOnly };
  }, [items, today]);

  const popular = items.filter((i) => i.kind === 'salon').slice(0, 8);
  const todayRail = useRail();
  const salonRail = useRail();
  const masterRail = useRail();
  const avgRating = items.length ? (items.reduce((a, i) => a + i.rating, 0) / items.length).toFixed(1) : '4.8';
  const salonsById = useMemo(() => new Map(items.filter((i) => i.salon).map((i) => [i.id, i.salon!])), [items]);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const sp = toSearchParams({ q: q.trim() || undefined, district: (district || undefined) as District | undefined, date: date || undefined, available_today: date === today ? true : undefined });
    if (date === today) sp.delete('date');
    navigate(cp(`/catalog${sp.toString() ? '?' + sp : ''}`));
  };

  const quick = ([1, 2, 3, 4, 5] as const).map((n) => t(`home.quick.${n}`));

  return (
    <>
      <div className={`${s.dark} on-dark`}>
        <div className={s.orb} aria-hidden="true" />
        <div className={s.orb2} aria-hidden="true" />
        <section className={s.hero}>
          <div className="wrap">
            <CityPrompt />
            <div className={s.watermark} aria-hidden="true">GENESIS</div>
            <h1>
              {t('home.hero.title1')} <em>{t('home.hero.title2')}</em>
            </h1>
            <p className={s.lead}>{t('home.hero.lead')}</p>

            <form className={s.search} role="search" aria-label={t('home.search.label')} onSubmit={onSearch}>
              <Input onDark label={t('home.search.what')} icon="search" placeholder={t('home.search.whatPh')} value={q} onChange={(e) => setQ(e.target.value)} />
              <Select onDark label={t('home.search.where')} value={district} onChange={(e) => setDistrict(e.target.value)}>
                <option value="">{t('home.search.anyDistrict')}</option>
                {api.meta.districts(city).map((d) => (
                  <option key={d.id} value={d.id}>{t(`district.${d.id}` as TKey)}</option>
                ))}
              </Select>
              <DateField onDark label={t('home.search.when')} value={date} onChange={setDate} />
              <Button type="submit" className={s.searchBtn} leading={<Icon name="search" size={18} />}>
                {t('home.search.submit')}
              </Button>
            </form>
            <div className={s.quick}>
              {quick.map((w) => (
                <Chip key={w} dark onClick={() => navigate(cp(`/catalog?q=${encodeURIComponent(w)}`))}>{w}</Chip>
              ))}
            </div>
            <Link to={cp('/photo-search')} className={s.photoCta}>
              <span className={s.photoCtaIcon} aria-hidden="true"><Icon name="sparkles" size={18} /></span>
              <span><b>{t('photo.cta')}</b><small>{t('photo.ctaText')}</small></span>
              <Icon name="chevronRight" size={18} />
            </Link>

            <div className={s.stats}>
              <div><b>{all.data?.total ?? '—'}</b><span>{t('home.stats.places')}</span></div>
              <div><b>{api.meta.districts(city).length}</b><span>{t('home.stats.districts')}</span></div>
              <div><b>{avgRating}</b><span>{t('home.stats.rating')}</span></div>
            </div>
          </div>
        </section>
      </div>

      <Section>
        <SectionHead title={t('home.cats.title')} text={t('home.cats.text')} />
        <ul className={s.cats}>
          {api.meta.categories().map((c) => {
            const count = items.filter((i) => i.categories.includes(c.id)).length;
            return (
              <li key={c.id}>
                <Link to={cp(`/catalog?category=${c.id}`)} className={`${s.cat} ${CATEGORY_PHOTOS[c.id] ? s.catWithPhoto : ''}`} style={{ background: `linear-gradient(150deg, ${c.gradient[0]}, ${c.gradient[1]})` }}>
                  {/* фото категории (если есть) — фоном, с затемнением снизу; иначе градиент с иконкой */}
                  {CATEGORY_PHOTOS[c.id] && <img className={s.catPhoto} src={CATEGORY_PHOTOS[c.id]} alt="" loading="lazy" />}
                  <span className={s.catIcon}>
                    <CategoryIcon category={c.id} size={CATEGORY_PHOTOS[c.id] ? 18 : 40} strokeWidth={CATEGORY_PHOTOS[c.id] ? 2 : 1.6} />
                  </span>
                  <span className={s.catText}>
                    <b>{t(`cat.${c.id}` as TKey)}</b>
                    <span>{all.loading ? '…' : plural(count, 'plural.places')}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section sand>
        <SectionHead
          eyebrow={<><Icon name="bolt" size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> live</>}
          title={todayItems.hasToday || all.loading ? t('home.today.title') : t('home.today.nearest')}
          text={todayItems.hasToday || all.loading ? t('home.today.text') : t('home.today.emptyText')}
          action={<div className={s.headActions}><RailArrows rail={todayRail} /><Button variant="outline" size="sm" to={cp(todayItems.hasToday ? '/catalog?available_today=1&sort=nearest_slot' : '/catalog?sort=nearest_slot')}>{t('common.showAll')}</Button></div>}
        />
        {all.error ? (
          <ErrorState message={all.error.detail} onRetry={all.reload} />
        ) : (
          <Rail rail={todayRail} label={todayItems.hasToday || all.loading ? t('home.today.title') : t('home.today.nearest')} busy={all.loading} className={s.todayRail}>
            {all.loading
              ? Array.from({ length: 4 }, (_, i) => (
                  <li key={i} className={s.slotCard}><Skeleton h={34} w="50%" /><Skeleton h={16} w="80%" /><Skeleton h={14} w="60%" /><Skeleton h={40} r={20} /></li>
                ))
              : todayItems.list.map((it) => <TodaySlotCard key={it.id} item={it} />)}
          </Rail>
        )}
      </Section>

      <Section>
        <SectionHead title={t('home.salons.title')} text={t('home.salons.text')} action={<div className={s.headActions}><RailArrows rail={salonRail} /><Button variant="outline" size="sm" to={cp('/catalog?kind=salon')}>{t('common.showAll')}</Button></div>} />
        <Rail rail={salonRail} label={t('home.salons.title')} busy={all.loading} className={s.cardRail}>
          {all.loading ? Array.from({ length: 3 }, (_, i) => <li key={i}><ProviderCardSkeleton /></li>) : popular.map((it) => <li key={it.id}><ProviderCard item={it} /></li>)}
        </Rail>
      </Section>

      <Section sand>
        <SectionHead title={t('home.masters.title')} text={t('home.masters.text')} action={<div className={s.headActions}><RailArrows rail={masterRail} /><Button variant="outline" size="sm" to={cp('/catalog?kind=private')}>{t('filters.kind.private')}</Button></div>} />
        {masters.error ? (
          <ErrorState message={masters.error.detail} onRetry={masters.reload} />
        ) : (
          <Rail rail={masterRail} label={t('home.masters.title')} busy={masters.loading} className={s.cardRail}>
            {masters.loading
              ? Array.from({ length: 3 }, (_, i) => <li key={i}><MasterCardSkeleton /></li>)
              : masters.data!.items.slice(0, 8).map((m) => (
                  <li key={m.id}><MasterCard master={m} salon={m.salon_id ? salonsById.get(m.salon_id) : null} /></li>
                ))}
          </Rail>
        )}
      </Section>

      <Section>
        <SectionHead title={t('home.how.title')} />
        <ol className={s.steps}>
          {[1, 2, 3, 4].map((n) => (
            <li key={n} className={s.step}>
              <span className={s.stepNum}>0{n}</span>
              <h3>{t(`home.how.${n}.t` as TKey)}</h3>
              <p>{t(`home.how.${n}.d` as TKey)}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section sand>
        <SectionHead title={t('home.why.title')} />
        <ul className={s.why}>
          {(['home', 'clock', 'shield', 'globe'] as IconName[]).map((ic, i) => (
            <li key={ic} style={{ display: 'flex' }}>
              <Card variant="white">
                <div className={s.whyIcon}><Icon name={ic} size={22} /></div>
                <h3>{t(`home.why.${i + 1}.t` as TKey)}</h3>
                <p>{t(`home.why.${i + 1}.d` as TKey)}</p>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <div className={`${s.biz} on-dark`}>
          <div>
            <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#8FB1FF' }}>{t('home.biz.eyebrow')}</span>
            <h2 style={{ marginTop: 10 }}>{t('home.biz.title')}</h2>
            <p>{t('home.biz.text')}</p>
            <div className={s.bizActions}>
              <Button to="/business#connect">{t('home.biz.cta')}</Button>
              <Button to="/business" variant="glass">{t('home.biz.more')}</Button>
            </div>
          </div>
          <div className={s.bizStats}>
            <Card variant="glass"><b>−60%</b><span>{t('home.biz.s1')}</span></Card>
            <Card variant="glass"><b>15 {t('common.min')}</b><span>{t('home.biz.s2')}</span></Card>
            <Card variant="glass"><b>0 ₸</b><span>{t('home.biz.s3')}</span></Card>
          </div>
        </div>
      </Section>
    </>
  );
}

function TodaySlotCard({ item }: { item: SearchItem }) {
  const { t } = useT();
  const { date, minutes } = parseIso(item.nearest_slot!.starts_at);
  const isToday = date === todayKey();
  return (
    <li className={s.slotCard}>
      <span className={`${s.slotDay} ${isToday ? '' : s.later}`}>{formatDayLabel(date, t)}</span>
      <span className={s.slotTime}>{minToHHMM(minutes)}</span>
      <Link to={providerHref(item)} className={s.slotName}>{item.name}</Link>
      <span className={s.slotMeta}>
        {item.categories.slice(0, 2).map((c) => t(`cat.${c}` as TKey)).join(' · ')} · {t(`district.${item.district}` as TKey)}
      </span>
      <Button to={providerBookHref(item)} variant="dark" size="sm" block>{t('card.book')}</Button>
    </li>
  );
}
