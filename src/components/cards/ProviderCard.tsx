import { Link } from 'react-router-dom';
import type { SearchItem } from '@/types';
import { useT, type TKey } from '@/i18n';
import { Badge, Icon, PhotoBox, Rating, Skeleton } from '@/components/ui';
import { formatPrice } from '@/lib/format';
import { TwoGisLinks } from './TwoGisLinks';
import { FavoriteButton } from './FavoriteButton';
import { CategoryIcon } from '@/components/icons';
import { SlotChip } from './SlotChip';
import s from './cards.module.css';
import { cx } from '@/lib/cx';

interface Props {
  item: SearchItem;
  compact?: boolean;
  highlight?: boolean;
  onHover?: (id: string | null) => void;
  headingLevel?: 'h2' | 'h3';
}

export function providerHref(item: Pick<SearchItem, 'kind' | 'id' | 'city'>) {
  return item.kind === 'salon' ? `/${item.city}/salon/${item.id}` : `/${item.city}/master/${item.id}`;
}

export function providerBookHref(item: SearchItem, withSlot = true) {
  const base = item.kind === 'salon' ? `/${item.city}/book?salon_id=${item.id}` : `/${item.city}/book?master_id=${item.id}`;
  if (withSlot && item.nearest_slot && item.kind === 'salon') return `${base}&master_id=${item.nearest_slot.master_id}`;
  return base;
}

export function ProviderCard({ item, compact, highlight, onHover, headingLevel: H = 'h3' }: Props) {
  const { t } = useT();
  const photo = item.salon?.photos[0] ?? item.master?.portfolio[0];
  return (
    <article
      className={cx(s.card, compact && s.compact, highlight && s.highlight)}
      onMouseEnter={onHover ? () => onHover(item.id) : undefined}
      onMouseLeave={onHover ? () => onHover(null) : undefined}
      onFocus={onHover ? () => onHover(item.id) : undefined}
    >
      <div className={s.media}>
        <PhotoBox name={item.name} photo={photo} ratio={compact ? undefined : '16 / 10'} cover={{ theme: item.categories[0], seed: item.id }} />
        {!compact && (
          <div className={s.mediaBadges}>
            {item.kind === 'private' && <Badge tone="dark">{t('common.private')}</Badge>}
            {item.home_visit && <Badge tone="gradient">{t('common.homeVisit')}</Badge>}
          </div>
        )}
        {!compact && <FavoriteButton kind={item.kind === 'salon' ? 'salon' : 'master'} id={item.id} name={item.name} />}
      </div>
      <div className={s.body}>
        <div className={s.titleRow}>
          <H className={s.title}>
            <Link to={providerHref(item)} className={s.stretched}>
              {item.name}
            </Link>
          </H>
        </div>
        <div className={s.meta}>
          <Rating value={item.rating} count={compact ? undefined : item.reviews_count} />
          {item.district && (
            <span>
              <Icon name="pin" size={14} /> {t(`district.${item.district}` as TKey)}
            </span>
          )}
          {item.distance_km !== null && <span>{t('card.km', { n: item.distance_km })}</span>}
          {compact && item.kind === 'private' && <Badge tone="dark">{t('common.private')}</Badge>}
        </div>
        {!compact && (
          <div className={s.cats}>
            {item.categories.slice(0, 3).map((c) => (
              <Badge key={c}><CategoryIcon category={c} size={13} strokeWidth={2} />{t(`cat.${c}` as TKey)}</Badge>
            ))}
          </div>
        )}
        <TwoGisLinks city={item.city} lat={item.lat} lng={item.lng} name={item.name} />
        <div className={s.foot}>
          <span className={s.price}>{t('card.priceFrom', { price: formatPrice(item.min_price) })}</span>
          <div className={s.actions}>
            <SlotChip slot={item.nearest_slot} bookHref={providerBookHref(item)} />
          </div>
        </div>
      </div>
    </article>
  );
}

export function ProviderCardSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className={cx(s.skel, compact && s.compact)} aria-hidden="true" style={compact ? { display: 'flex' } : undefined}>
      <Skeleton h={compact ? 110 : undefined} w={compact ? 120 : '100%'} r={0} style={compact ? undefined : { aspectRatio: '16 / 10', height: 'auto' }} />
      <div style={{ flex: 1 }}>
        <Skeleton h={20} w="70%" />
        <Skeleton h={14} w="50%" />
        <Skeleton h={14} w="40%" />
        <Skeleton h={34} w="60%" r={20} />
      </div>
    </div>
  );
}
