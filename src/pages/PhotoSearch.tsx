import { useEffect, useMemo, useRef, useState } from 'react';
import { MasterAvatar } from '@/components/cards/MasterAvatar';
import { Link } from 'react-router-dom';
import { api, toApiError, type PhotoMatch } from '@/api';
import { useT } from '@/i18n';
import { useCity } from '@/hooks/useCity';
import { Page } from '@/components/layout/Page';
import { Badge, Button, Chip, EmptyState, Icon, InlineError, NailArt, PhotoBox, Rating, Skeleton } from '@/components/ui';
import { SlotChip } from '@/components/cards/SlotChip';
import { NAIL_TAG_GROUPS, NAIL_TAG_LABEL } from '@/data/nails';
import { compressImage } from '@/lib/image';
import { formatPrice } from '@/lib/format';
import { localize as l } from '@/lib/locale';
import type { NailLook, NailTag, NailTagGroup } from '@/types';
import s from './PhotoSearch.module.css';

/** Примеры фото — если своего нет под рукой. Признаки у примеров известны заранее. */
const SAMPLES: Array<{ id: string; look: NailLook; tags: NailTag[] }> = [
  { id: 'nude', look: { length: 'medium', shape: 'almond', technique: ['gel'], design: ['solid'], colors: ['#E8C4B0', '#F6E7DF'] }, tags: ['medium', 'almond', 'gel', 'solid'] },
  { id: 'french', look: { length: 'short', shape: 'square', technique: ['gel', 'french'], design: ['solid'], colors: ['#F2D9D0', '#FFFFFF'] }, tags: ['short', 'square', 'french', 'solid'] },
  { id: 'extreme', look: { length: 'xlong', shape: 'stiletto', technique: ['acrylic', 'extension'], design: ['extreme', '3d', 'rhinestones'], colors: ['#1B1B24', '#C6F23C'] }, tags: ['xlong', 'stiletto', 'acrylic', 'extension', 'extreme', '3d', 'rhinestones'] },
];
/** длина и форма — один вариант, техника и дизайн — несколько */
const SINGLE: NailTagGroup[] = ['length', 'shape'];
const GROUPS = Object.keys(NAIL_TAG_GROUPS) as NailTagGroup[];

type Phase = 'empty' | 'analyzing' | 'ready';

export default function PhotoSearch() {
  const { t } = useT();
  const { city } = useCity();
  const [phase, setPhase] = useState<Phase>('empty');
  const [image, setImage] = useState<string | null>(null);
  const [sample, setSample] = useState<NailLook | null>(null);
  const [recognized, setRecognized] = useState(true);
  const [tags, setTags] = useState<NailTag[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [results, setResults] = useState<PhotoMatch[] | null>(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLHeadingElement>(null);

  const onFile = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setErr(null);
    setSample(null);
    try {
      const data = await compressImage(f, 720, 0.7);
      setImage(data);
      setPhase('analyzing');
      setResults(null);
      const r = await api.photoSearch.analyze(data);
      setRecognized(r.recognized);
      setTags(r.tags);
      setPhase('ready');
    } catch (e) {
      setErr(e instanceof Error && e.message === 'not-image' ? t('photo.badFile') : toApiError(e).detail || t('photo.badFile'));
      setPhase(image ? 'ready' : 'empty');
    }
  };

  const pickSample = async (x: (typeof SAMPLES)[number]) => {
    setErr(null);
    setImage(null);
    setSample(x.look);
    setPhase('analyzing');
    setResults(null);
    await new Promise((r) => setTimeout(r, 1000));
    setRecognized(true);
    setTags(x.tags);
    setPhase('ready');
  };

  const toggle = (tag: NailTag, group: NailTagGroup) => {
    setTags((cur) => {
      if (cur.includes(tag)) return cur.filter((x) => x !== tag);
      const rest = SINGLE.includes(group) ? cur.filter((x) => !NAIL_TAG_GROUPS[group].includes(x)) : cur;
      return [...rest, tag];
    });
  };

  // подбор мастеров при каждом изменении признаков
  const key = useMemo(() => [...tags].sort().join(','), [tags]);
  useEffect(() => {
    if (phase !== 'ready') return;
    let alive = true;
    setLoading(true);
    api.photoSearch.search(city, tags).then((r) => {
      if (!alive) return;
      setResults(r.items);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [key, city, phase]); // eslint-disable-line react-hooks/exhaustive-deps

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
                  <Button onClick={() => fileRef.current?.click()} leading={<Icon name="grid" size={18} />}>{t('photo.gallery')}</Button>
                  <Button variant="secondary" onClick={() => camRef.current?.click()} leading={<Icon name="eye" size={18} />}>{t('photo.camera')}</Button>
                </div>
              </div>
            ) : (
              <div className={s.preview}>
                <div className={s.previewImg}>
                  {image ? <img src={image} alt={t('photo.preview')} /> : sample && <div role="img" aria-label={t('photo.preview')} className={s.sampleBox}><NailArt look={sample} /></div>}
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
                        <span className={s.sampleBox}><NailArt look={x.look} /></span>
                        <span>{t(`photo.sample.${x.id}` as 'photo.sample.nude')}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {phase === 'ready' && (
              <div className={s.tags}>
                <p className={recognized ? s.ok : s.warn} role="status">
                  <Icon name={recognized ? 'check' : 'alert'} size={16} /> {recognized ? t('photo.recognized') : t('photo.notRecognized')}
                </p>
                {GROUPS.map((g) => (
                  <fieldset key={g} className={s.group}>
                    <legend>{t(`photo.group.${g}` as 'photo.group.length')}</legend>
                    <div className={s.chips}>
                      {NAIL_TAG_GROUPS[g].map((tag) => (
                        <Chip key={tag} selected={tags.includes(tag)} onClick={() => toggle(tag, g)}>{l(NAIL_TAG_LABEL[tag])}</Chip>
                      ))}
                    </div>
                  </fieldset>
                ))}
                <Button variant="dark" className={s.toResults} onClick={() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{t('photo.toResults')}</Button>
              </div>
            )}
          </section>

          <section className={s.results} aria-labelledby="ph-res" aria-busy={loading}>
            <h2 id="ph-res" ref={resultsRef}>{t('photo.results')}{results ? ` · ${results.length}` : ''}</h2>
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
                {tags.includes('extreme') && <p className={s.hint}><Icon name="bolt" size={15} /> {t('photo.extremeFirst')}</p>}
                <ul className={s.list}>
                  {results?.map((r) => <MatchCard key={r.master.id} r={r} />)}
                </ul>
              </>
            )}
          </section>
        </div>
      </div>
    </Page>
  );
}

function MatchCard({ r }: { r: PhotoMatch }) {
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
          <Rating value={m.rating} count={m.reviews_count} />
        </div>
        <Badge tone={r.match >= 80 ? 'success' : r.match >= 60 ? 'accent' : 'neutral'} className={s.match}>{t('photo.match', { n: r.match })}</Badge>
      </div>
      <p className={s.similarTitle}>{t('photo.similar')}</p>
      <ul className={s.works}>
        {r.works.map((w) => <li key={w.id}><PhotoBox photo={w} name={m.name} ratio="1 / 1" showInitials={false} hideCaption /></li>)}
      </ul>
      <div className={s.cardFoot}>
        <b className={s.price}>{t('card.priceFrom', { price: formatPrice(r.min_price) })}</b>
        <SlotChip slot={r.nearest_slot} bookHref={r.nearest_slot ? `${bookHref}&starts_at=${encodeURIComponent(r.nearest_slot.starts_at)}` : bookHref} />
        <Button to={bookHref} size="sm" className={s.book}>{t('photo.book')}</Button>
      </div>
    </li>
  );
}
