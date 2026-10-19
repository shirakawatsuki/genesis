import { useEffect, useState } from 'react';
import { api, DEMO_SALON_ID, toApiError } from '@/api';
import { useT } from '@/i18n';
import { Icon, InlineError, PhotoBox, Skeleton, useToast } from '@/components/ui';
import { compressImage } from '@/lib/image';
import type { Category } from '@/types';
import s from './dash.module.css';

const MAX = 4;

/** Кабинет → Услуги: свои фото салона. Загруженное фото заменяет иллюстрацию-обложку в каталоге, на карте и на странице салона. */
export function SalonPhotosCard({ theme }: { theme: Category }) {
  const { t } = useT();
  const toast = useToast();
  const [list, setList] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api.business.photos().then(setList);
  }, []);

  const save = async (next: string[]) => {
    setErr(null);
    try {
      setList(await api.business.setPhotos(next));
      toast.show(t('dash.photos.saved'), 'success');
    } catch (e) {
      setErr(toApiError(e).detail);
    }
  };

  const add = async (files: FileList | null) => {
    if (!files?.length || !list) return;
    setBusy(true);
    const out: string[] = [];
    for (const f of Array.from(files).slice(0, MAX - list.length)) {
      try {
        out.push(await compressImage(f, 960, 0.72));
      } catch {
        setErr(t('booking.referenceBadFile'));
      }
    }
    setBusy(false);
    if (out.length) save([...list, ...out]);
  };

  if (!list) return <Skeleton h={160} r={18} style={{ marginBottom: 16 }} />;
  return (
    <section className={s.prepayCard} aria-labelledby="photos-h">
      <div className={s.prepayHead}>
        <div>
          <h2 id="photos-h">{t('dash.photos.title')}</h2>
          <p>{t('dash.photos.text')}</p>
        </div>
      </div>
      <ul className={s.photoGrid}>
        {list.length === 0 && (
          <li className={s.photoItem}>
            <PhotoBox name={t('dash.photos.cover')} photo={{ id: 'cover', url: null, gradient: ['#1E2A47', '#7C5CFF'], caption: { ru: '', kk: '', en: '' } }} ratio="16 / 10" cover={{ theme, seed: DEMO_SALON_ID }} />
            <span className={s.photoTag}>{t('dash.photos.cover')}</span>
          </li>
        )}
        {list.map((src, i) => (
          <li key={i} className={s.photoItem}>
            <img src={src} alt={`${t('dash.photos.title')} ${i + 1}`} />
            <button type="button" className={s.photoDel} onClick={() => save(list.filter((_, j) => j !== i))} aria-label={t('dash.photos.remove', { n: i + 1 })}>
              <Icon name="trash" size={16} />
            </button>
          </li>
        ))}
        {list.length < MAX && (
          <li>
            <label className={s.photoAdd}>
              <input type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
              <Icon name={busy ? 'refresh' : 'plus'} size={22} />
              <span>{busy ? t('booking.referenceProcessing') : t('dash.photos.add')}</span>
            </label>
          </li>
        )}
      </ul>
      {err && <InlineError>{err}</InlineError>}
    </section>
  );
}
