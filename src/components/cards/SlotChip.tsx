import { Link } from 'react-router-dom';
import type { NearestSlot } from '@/types';
import { useT } from '@/i18n';
import { formatSlot } from '@/lib/format';
import { todayKey } from '@/lib/dates';
import s from './cards.module.css';
import { cx } from '@/lib/cx';

/** Чип «ближайшее окно» — ведёт сразу в запись с выбранным мастером */
export function SlotChip({ slot, bookHref }: { slot: NearestSlot | null; bookHref: string }) {
  const { t } = useT();
  if (!slot) return <span className={cx(s.slot, s.none)}>{t('common.noSlots')}</span>;
  const label = formatSlot(slot.starts_at, t);
  const isToday = slot.starts_at.startsWith(todayKey());
  return (
    <Link to={bookHref} className={cx(s.slot, !isToday && s.later)} aria-label={t('card.slotAria', { time: label })}>
      {label}
    </Link>
  );
}
