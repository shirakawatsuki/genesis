import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, toApiError, type PhotoMatch } from '@/api';
import type { PhotoSort } from '@/api/photoSearch';
import { useT, type TKey } from '@/i18n';
import { useCity } from '@/hooks/useCity';
import { useGeolocation } from '@/hooks/useGeolocation';
import { Page } from '@/components/layout/Page';
import { Badge, Button, Chip, Cover, EmptyState, Icon, InlineError, NailArt, PhotoBox, Rating, Select, Skeleton } from '@/components/ui';
import { MasterAvatar } from '@/components/cards/MasterAvatar';
import { SlotChip } from '@/components/cards/SlotChip';
import { CategoryIcon } from '@/components/icons';
import { PHOTO_GROUPS, TAG_LABEL } from '@/data/photoTags';
import { compressImage } from '@/lib/image';
import { formatPrice } from '@/lib/format';
import { localize as l } from '@/lib/locale';
import type { Category, NailLook } from '@/types';
import s from './PhotoSearch.module.css';

/** Примеры — если своего фото нет. Признаки у примеров известны заранее. */
type Sample = { id: string; category: Category; tags: string[]; look?: NailLook };
const SAMPLES: Sample[] = [
  { id: 'nude', category: 'nails', look: { length: 'medium', shape: 'almond', technique: ['gel'], design: ['solid'], colors: ['#E8C4B0', '#F6E7DF'] }, tags: ['medium', 'almond', 'gel', 'solid'] },
  { id: 'extreme', category: 'nails', look: { length: 'xlong', shape: 'stiletto', technique: ['acrylic', 'extension'], design: ['extreme', '3d', 'rhinestones'], colors: ['#1B1B24', '#C6F23C'] }, tags: ['xlong', 'stiletto', 'acrylic', 'extension', 'extreme', '3d', 'rhinestones'] },
  { id: 'hair', category: 'hair', tags: ['hair.long', 'hair.event', 'hair.curls'] },
  { id: 'barber', category: 'barber', tags: ['bb.fade', 'bb.beard'] },
  { id: 'tattoo', category: 'tattoo', tags: ['tt.realism', 'tt.large', 'tt.bw'] },
  { id: 'brows', category: 'brows', tags: ['lash.fox', 'lash.volume'] },
  { id: 'makeup', category: 'makeup', tags: ['mk.smoky', 'mk.evening'] },
  { id: 'piercing', category: 'piercing', tags: ['pc.ear', 'pc.helix', 'pc.titanium'] },
  { id: 'face', category: 'face', tags: ['face.acne', 'face.clean'] },
  { id: 'epilation', category: 'epilation', tags: ['ep.sugar', 'ep.bikini'] },
];
const CATS: Category[] = ['hair', 'nails', 'brows', 'makeup', 'face', 'epilation', 'barber', 'tattoo', 'piercing'];
const SORTS: PhotoSort[] = ['match', 'near', 'cheap', 'today'];

type Phase = 'empty' | 'analyzing' | 'ready';

export default function PhotoSearch() {
  const { t } = useT();
  const { city } = useCity();
  const geo = useGeolocation();
  const [phase, setPhase] = useState<Phase>('empty');
  const [image, setImage] = useState<string | null>(null);
  const [sample, setSample] = useState<Sample | null>(null);
  const [recognized, setRecognized] = useState(true);
  const [category, setCategory] = useState<Category>('nails');
  const [tags, setTags] = useState<string[]>([]);
  const [sort, setSort] = useState<PhotoSort>('match');
  const [near, setNear] = useState<[number, number] | undefined>(undefined);
  const [nearNote, setNearNote] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [results, setResults] = useState<PhotoMatch[] | null>(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLHeadingElement>(null);

  const analyze = async (data: string, hint?: Category) => {
    setPhase('analyzing');
    setResults(null);
    const r = await api.photoSearch.analyze(data, hint);
    setRecognized(r.recognized);
    setCategory(r.category);
    setTags(r.tags);
    setPhase('ready');
  };

  const onFile = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setErr(null);
    setSample(null);
    try {
      const data = await compressImage(f, 720, 0.7);
      setImage(data);
      await analyze(data);
    } catch (e) {
      setErr(e instanceof Error && e.message === 'not-image' ? t('photo.badFile') : toApiError(e).detail || t('photo.badFile'));
      setPhase(image ? 'ready' : 'empty');
    }
  };

  const pickSample = async (x: Sample) => {
    setErr(null);
    setImage(null);
    setSample(x);
    setPhase('analyzing');
    setResults(null);
    await new Promise((r) => setTimeout(r, 1000));
    setRecognized(true);
    setCategory(x.category);
    setTags(x.tags);
    setPhase('ready');
  };

  /** смена категории вручную: признаки — заново (для своего фото — повторный «анализ» в этой категории) */
  const changeCategory = (c: Category) => {
    if (c === category) return;
    setCategory(c);
    if (image) analyze(image, c);
    else setTags([]);
  };

  const toggle = (tag: string, single: boolean, groupTags: string[]) => {
    setTags((cur) => {
      if (cur.includes(tag)) return cur.filter((x) => x !== tag);
      const rest = single ? cur.filter((x) => !groupTags.includes(x)) : cur;
      return [...rest, tag];
    });
  };

  const changeSort = async (v: PhotoSort) => {
    setSort(v);
    if (v === 'near' && !near) {
      const ll = await geo.request(api.meta.cityCenter(city), api.meta.city(city).radius_km);
      setNear(ll ?? api.meta.cityCenter(city));
      setNearNote(!ll);
    }
  };

  const key = useMemo(() => [...tags].sort().join(','), [tags]);
  useEffect(() => {
    if (phase !== 'ready') return;
    let alive = true;
    setLoading(true);
    api.photoSearch.search(city, category, tags, sort, near).then((r) => {
      if (!alive) return;
      setResults(r.items);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [key, city, category, phase, sort, near?.[0], near?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => {
    setPhase('empty');
    setImage(null);
    setSample(null);
    setTags([]);
    setResults(null);
  };

  return (
    <Page sand>
      <div className="wrap">
        <div className={s.top}>
          <h1>{t('photo.title')}</h1>
          <p>{t('photo.lead')}</p>
          <p className={s.ai}><Icon name="sparkles" size={16} /> {t('photo.aiNote')}</p>
        </div>

        <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { onFile(e.target.files); e.target.value = ''; }} />
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { onFile(e.target.files); e.target.value = ''; }} />

        <div className={s.layout}>
          <section className={s.panel} aria-labelledby="ph-photo">
            <h2 id="ph-photo" className="sr-only">{t('photo.preview')}</h2>
            {phase === 'empty' ? (
              <div className={s.drop}>
                <span className={s.dropIcon}><Icon name="plus" size={28} /></span>
                <b>{t('photo.dropTitle')}</b>
                <div className={s.dropBtns}>
                  <Button onClick={() => camRef.current?.click()} leading={<Icon name="eye" size={18} />}>{t('photo.camera')}</Button>
                  <Button variant="secondary" onClick={() => fileRef.current?.click()} leading={<Icon name="grid" size={18} />}>{t('photo.gallery')}</Button>
                </div>
              </div>
            ) : (
              <div className={s.preview}>
                <div className={s.previewImg}>
                  {image ? (
                    <img src={image} alt={t('photo.preview')} />
                  ) : sample && (
                    <div role="img" aria-label={t('photo.preview')} className={s.sampleBox}>
                      {sample.look ? <NailArt look={sample.look} /> : <Cover theme={sample.category} seed={sample.id} />}
                    </div>
                  )}
                  {phase === 'analyzing' && <div className={s.scan} role="status"><span>{t('photo.analyzing')}</span></div>}
                </div>
                <Button variant="ghost" size="sm" onClick={reset} leading={<Icon name="refresh" size={16} />}>{t('photo.change')}</Button>
              </div>
            )}
            {err && <InlineError>{err}</InlineError>}

            {phase === 'empty' && (
              <div className={s.samples}>
                <p>{t('photo.or')}</p>
                <ul>
                  {SAMPLES.map((x) => (
                    <li key={x.id}>
                      <button type="button" onClick={() => pickSample(x)} className={s.sample}>
                        <span className={s.sampleBox}>{x.look ? <NailArt look={x.look} /> : <Cover theme={x.category} seed={x.id} />}</span>
                        <span>{t(`photo.sample.${x.id}` as TKey)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {phase === 'ready' && (
              <div className={s.tags}>
                <p className={recognized ? s.ok : s.warn} role="status">
                  <Icon name={recognized ? 'check' : 'alert'} size={16} />{' '}
                  {recognized ? t('photo.recognizedCat', { cat: t(`cat.${category}` as TKey) }) : t('photo.notRecognized')}
                </p>
                <fieldset className={s.group}>
                  <legend>{t('photo.category')}</legend>
                  <p className={s.groupHint}>{t('photo.categoryHint')}</p>
                  <div className={s.chips}>
                    {CATS.map((c) => (
                      <Chip key={c} selected={category === c} onClick={() => changeCategory(c)} icon={<CategoryIcon category={c} size={16} />}>
                        {t(`cat.${c}` as TKey)}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
                {PHOTO_GROUPS[category].map((g) => (
                  <fieldset key={g.id} className={s.group}>
                    <legend>{l(g.label)}</legend>
                    <div className={s.chips}>
                      {g.tags.map((tag) => (
                        <Chip key={tag} selected={tags.includes(tag)} onClick={() => toggle(tag, !!g.single, g.tags)}>{l(TAG_LABEL[tag])}</Chip>
                      ))}
                    </div>
                  </fieldset>
                ))}
                <Button variant="dark" className={s.toResults} onClick={() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{t('photo.toResults')}</Button>
              </div>
            )}
          </section>

          <section className={s.results} aria-labelledby="ph-res" aria-busy={loading}>
            <div className={s.resHead}>
              <h2 id="ph-res" ref={resultsRef}>{t('photo.results')}{results ? ` · ${results.length}` : ''}</h2>
              {phase === 'ready' && (
                <Select label={t('photo.sort')} hideLabel className={s.sortBox} value={sort} onChange={(e) => changeSort(e.target.value as PhotoSort)}>
                  {SORTS.map((x) => <option key={x} value={x}>{t(`photo.sort.${x}` as TKey)}</option>)}
                </Select>
              )}
            </div>
            {phase !== 'ready' ? (
              <p className={s.hint}>{phase === 'analyzing' ? t('photo.analyzing') : t('photo.resultsHint')}</p>
            ) : !tags.length ? (
              <p className={s.hint}>{t('photo.noTags')}</p>
            ) : loading && !results ? (
              <div className={s.list}>{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={220} r={18} />)}</div>
            ) : results && results.length === 0 ? (
              <EmptyState icon="search" title={t('photo.emptyTitle')} text={t('photo.empty')} />
            ) : (
              <>
                {sort === 'near' && nearNote && <p className={s.hint}><Icon name="info" size={15} /> {t('photo.nearFallback')}</p>}
                {sort === 'match' && <p className={s.hint}><Icon name="bolt" size={15} /> {category === 'nails' && tags.includes('extreme') ? t('photo.extremeFirst') : t('photo.specialists')}</p>}
                <ul className={s.list}>
                  {results?.map((r) => <MatchCard key={r.master.id} r={r} category={category} />)}
                </ul>
              </>
            )}
          </section>
        </div>
      </div>
    </Page>
  );
}

function MatchCard({ r, category }: { r: PhotoMatch; category: Category }) {
  const { t } = useT();
  const m = r.master;
  const city = m.city;
  const bookHref = `/${city}/book?${r.salon ? `salon_id=${r.salon.id}&` : ''}master_id=${m.id}&service_id=${r.service_id}`;
  return (
    <li className={s.card}>
      <div className={s.cardHead}>
        <MasterAvatar master={m} size={48} />
        <div className={s.who}>
          <h3><Link to={`/${city}/master/${m.id}`}>{m.name}</Link></h3>
          <p>{r.salon ? <Link to={`/${city}/salon/${r.salon.id}`}>{r.salon.name}</Link> : t('common.private')} · {l(m.role)}</p>
          <p className={s.where}>
            <Icon name="pin" size={14} /> {r.district ? t(`district.${r.district}` as TKey) : ''}
            {r.distance_km !== null && <> · {t('card.km', { n: r.distance_km })}</>}
          </p>
          <Rating value={m.rating} count={m.reviews_count} />
        </div>
        <Badge tone={r.match >= 80 ? 'success' : r.match >= 60 ? 'accent' : 'neutral'} className={s.match}>{t('photo.match', { n: r.match })}</Badge>
      </div>
      <p className={s.similarTitle}>{t('photo.similar')}</p>
      <ul className={s.works}>
        {r.works.map((w) => (
          <li key={w.id}>
            <PhotoBox photo={w} name={`${m.name}: ${l(w.caption)}`} ratio="1 / 1" showInitials={false} hideCaption cover={{ theme: category, seed: w.id }} />
          </li>
        ))}
      </ul>
      <div className={s.cardFoot}>
        <b className={s.price}>{t('card.priceFrom', { price: formatPrice(r.min_price) })}</b>
        <SlotChip slot={r.nearest_slot} bookHref={r.nearest_slot ? `${bookHref}&starts_at=${encodeURIComponent(r.nearest_slot.starts_at)}` : bookHref} />
        <Button to={bookHref} size="sm" className={s.book}>{t('photo.book')}</Button>
      </div>
    </li>
  );
}
