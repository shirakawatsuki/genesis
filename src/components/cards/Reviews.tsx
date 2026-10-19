import { useEffect, useState } from 'react';
import type { Review, ReviewTarget } from '@/types';
import { api, toApiError } from '@/api';
import { useT } from '@/i18n';
import { Avatar, Button, EmptyState, InlineError, Rail, RailArrows, Skeleton, Stars, useRail } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { parseIso } from '@/lib/dates';
import { localize as l } from '@/lib/locale';
import s from './detail.module.css';

const PAGE = 4;

export function ReviewCard({ review }: { review: Review }) {
  const { t } = useT();
  return (
    <li className={s.review}>
      <Stars value={review.rating} />
      <p>{l(review.text)}</p>
      <div className={s.who}>
        <Avatar name={review.author} size={38} />
        <div>
          <b>{review.author}</b>
          <small>{formatDate(parseIso(review.created_at).date, t)}</small>
        </div>
      </div>
    </li>
  );
}

/** Отзывы с пагинацией offset/limit — как будет на бэкенде */
export function Reviews({ targetType, targetId }: { targetType: ReviewTarget; targetId: string }) {
  const { t, lang } = useT();
  const [items, setItems] = useState<Review[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = (offset: number) => {
    setLoading(true);
    setError(null);
    api.reviews
      .list({ target_type: targetType, target_id: targetId, offset, limit: PAGE })
      .then((r) => {
        setItems((prev) => (offset === 0 ? r.items : [...prev, ...r.items]));
        setTotal(r.total);
      })
      .catch((e) => setError(toApiError(e).detail))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setItems([]);
    load(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetType, targetId, lang]);

  const rail = useRail();
  const available = items.length;
  // в моке total = общее число отзывов, а подгружаемая выборка ограничена — «ещё» показываем, пока сервер что-то отдаёт
  const canMore = !loading && available > 0 && available % PAGE === 0;

  if (!loading && !error && items.length === 0) return <EmptyState icon="message" title={t('reviews.empty')} text={t('reviews.emptyText')} />;
  return (
    <div>
      <div className={s.railHead}><RailArrows rail={rail} label={t('salon.reviews')} /></div>
      <Rail rail={rail} label={t('salon.reviews')} busy={loading} className={s.reviewRail}>
        {items.map((r) => <ReviewCard key={r.id} review={r} />)}
        {loading && Array.from({ length: items.length ? 2 : PAGE }, (_, i) => (
          <li key={'sk' + i} className={s.review}><Skeleton h={14} w={90} /><Skeleton h={14} /><Skeleton h={14} w="70%" /></li>
        ))}
      </Rail>
      {error && <div style={{ marginTop: 12 }}><InlineError>{error}</InlineError></div>}
      <div className={s.revFoot}>
        {canMore && <Button variant="secondary" onClick={() => load(items.length)}>{t('reviews.more')}</Button>}
        {total > 0 && <span>{t('reviews.shown', { shown: available, total })}</span>}
      </div>
    </div>
  );
}
