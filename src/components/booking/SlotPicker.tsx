import { useEffect, useState } from 'react';
import { api } from '@/api';
import { useT } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { Chip, ErrorState, Skeleton } from '@/components/ui';
import { dayOfMonth, parseIso, minToHHMM, todayKey } from '@/lib/dates';
import { formatDate, weekdayShort } from '@/lib/format';
import type { Slot } from '@/types';
import s from './booking.module.css';
import { cx } from '@/lib/cx';

interface Props {
  serviceId: string;
  masterId: string | 'any';
  value: Slot | null;
  onChange: (slot: Slot) => void;
  /** при переносе — не считать текущую запись занятой */
  excludeBookingId?: string;
  days?: number;
  idPrefix?: string;
}

/**
 * Выбор даты и времени. Окна приходят из api.slots — разные для каждого дня,
 * с учётом длительности услуги, существующих записей и прошедшего времени сегодня.
 */
export function SlotPicker({ serviceId, masterId, value, onChange, excludeBookingId, days = 14, idPrefix = 'sp' }: Props) {
  const { t, plural } = useT();
  const daysRes = useAsync(() => api.slots.days({ service_id: serviceId, master_id: masterId, days, exclude_booking_id: excludeBookingId }), [serviceId, masterId, excludeBookingId]);
  const [date, setDate] = useState<string | null>(value ? parseIso(value.starts_at).date : null);

  useEffect(() => {
    if (!daysRes.data) return;
    if (date && daysRes.data.some((d) => d.date === date)) return;
    const first = daysRes.data.find((d) => d.count > 0);
    setDate(first?.date ?? daysRes.data[0]?.date ?? todayKey());
  }, [daysRes.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const slotsRes = useAsync(async () => (date ? api.slots.list({ service_id: serviceId, master_id: masterId, date, exclude_booking_id: excludeBookingId }) : null), [serviceId, masterId, date, excludeBookingId]);

  if (daysRes.error) return <ErrorState message={daysRes.error.detail} onRetry={daysRes.reload} />;

  const morning = slotsRes.data?.slots.filter((x) => parseIso(x.starts_at).minutes < 12 * 60) ?? [];
  const day = slotsRes.data?.slots.filter((x) => { const m = parseIso(x.starts_at).minutes; return m >= 12 * 60 && m < 17 * 60; }) ?? [];
  const evening = slotsRes.data?.slots.filter((x) => parseIso(x.starts_at).minutes >= 17 * 60) ?? [];

  return (
    <div>
      <div className={s.days} role="listbox" aria-label={t('booking.date')}>
        {daysRes.loading && !daysRes.data
          ? Array.from({ length: 7 }, (_, i) => <Skeleton key={i} w={64} h={72} r={12} />)
          : daysRes.data!.map((d) => (
              <button
                key={d.date}
                type="button"
                role="option"
                aria-selected={d.date === date}
                className={s.day}
                disabled={!d.is_working || d.count === 0}
                onClick={() => setDate(d.date)}
                aria-label={`${formatDate(d.date, t)}, ${d.is_working ? plural(d.count, 'plural.slots') : t('master.dayOff')}`}
              >
                <span>{d.date === todayKey() ? t('common.today') : weekdayShort(d.date, t)}</span>
                <b>{dayOfMonth(d.date)}</b>
                <small className={cx(!d.is_working && s.off)}>{d.is_working ? (d.count ? d.count : '—') : t('master.dayOff')}</small>
              </button>
            ))}
      </div>

      {slotsRes.loading ? (
        <div className={s.times}>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} h={44} r={12} />)}</div>
      ) : slotsRes.error ? (
        <ErrorState message={slotsRes.error.detail} onRetry={slotsRes.reload} />
      ) : !slotsRes.data || slotsRes.data.slots.length === 0 ? (
        <p className={s.noSlots}>{t('master.slotsEmpty')}</p>
      ) : (
        <div className={s.timeGroups}>
          {([['booking.morning', morning], ['booking.day', day], ['booking.evening', evening]] as const).map(([k, list]) =>
            list.length ? (
              <div key={k} role="group" aria-labelledby={`${idPrefix}-${k}`}>
                <p className={s.groupLabel} id={`${idPrefix}-${k}`}>{t(k)}</p>
                <div className={s.times}>
                  {list.map((slot) => {
                    const sel = value?.starts_at === slot.starts_at;
                    return (
                      <Chip key={slot.starts_at} selected={sel} onClick={() => onChange(slot)} className={s.time}>
                        {minToHHMM(parseIso(slot.starts_at).minutes)}
                      </Chip>
                    );
                  })}
                </div>
              </div>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}
