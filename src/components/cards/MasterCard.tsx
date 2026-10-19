import { Link } from 'react-router-dom';
import { MasterAvatar } from '@/components/cards/MasterAvatar';
import { localize as l } from '@/lib/locale';
import type { Master, NearestSlot, Salon } from '@/types';
import { useT } from '@/i18n';
import { Badge, Rating, Skeleton } from '@/components/ui';
import { FavoriteButton } from './FavoriteButton';
import { SlotChip } from './SlotChip';
import s from './cards.module.css';

interface Props {
  master: Master;
  salon?: Salon | null;
  slot?: NearestSlot | null;
  showSlot?: boolean;
  bookHref?: string;
}

export function MasterCard({ master, salon, slot = null, showSlot = false, bookHref }: Props) {
  const { t, plural } = useT();
  const where = master.salon_id ? (salon ? t('card.mastersIn', { name: salon.name }) : '') : master.address ?? '';
  return (
    <article className={s.mcard}>
      <div className={s.mhead}>
        <MasterAvatar master={master} size={60} />
        <div>
          <h3 className={s.mname}>
            <Link to={`/${master.city}/master/${master.id}`} className={s.stretched}>
              {master.name}
            </Link>
          </h3>
          <div className={s.mrole}>{l(master.role)}</div>
          {where && <div className={s.mwhere}>{where}</div>}
        </div>
        <FavoriteButton kind="master" id={master.id} name={master.name} onPhoto={false} />
      </div>
      <p className={s.mbio}>{l(master.bio)}</p>
      <div className={s.mfoot}>
        <Rating value={master.rating} count={master.reviews_count} />
        <Badge>{t('common.experience', { n: plural(master.experience_years, 'plural.years') })}</Badge>
        {!master.salon_id && <Badge tone="dark">{t('common.private')}</Badge>}
      </div>
      {showSlot && <SlotChip slot={slot} bookHref={bookHref ?? `/${master.city}/book?master_id=${master.id}`} />}
    </article>
  );
}

export function MasterCardSkeleton() {
  return (
    <div className={s.mcard} aria-hidden="true">
      <div className={s.mhead}>
        <Skeleton w={60} h={60} r={30} />
        <div style={{ flex: 1, display: 'grid', gap: 8 }}>
          <Skeleton h={18} w="70%" />
          <Skeleton h={14} w="40%" />
        </div>
      </div>
      <Skeleton h={14} />
      <Skeleton h={14} w="80%" />
    </div>
  );
}
