import { useMemo, useState } from 'react';
import { localize as l } from '@/lib/locale';
import { api } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { EmptyState, ErrorState, Select, Skeleton, Badge } from '@/components/ui';
import { addDays, parseIso, todayKey } from '@/lib/dates';
import { formatDayLabel, formatPrice, formatTime } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import type { BookingExpanded } from '@/types';
import { useDash } from './context';
import { BookingActions, StatusBadge, uiStatus, type UiStatus } from './shared';
import s from './dash.module.css';
import { cx } from '@/lib/cx';

type Period = 'today' | 'week' | 'past';

export default function Bookings() {
  const { t } = useT();
  const { masters } = useDash();
  const [period, setPeriod] = useState<Period>('today');
  const [masterId, setMasterId] = useState('');
  const [status, setStatus] = useState<'' | UiStatus>('');
  const today = todayKey();
  const range = period === 'today' ? [today, today] : period === 'week' ? [today, addDays(today, 6)] : [addDays(today, -14), today];
  const res = useAsync(() => api.business.bookings({ from: range[0], to: range[1], master_id: masterId || undefined }), [range[0], range[1], masterId]);
  const replace = (b: BookingExpanded) => res.setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === b.id ? b : x)) } : d));

  const items = useMemo(() => {
    let list = res.data?.items ?? [];
    if (status) list = list.filter((b) => uiStatus(b) === status);
    return period === 'past' ? [...list].reverse() : list;
  }, [res.data, status, period]);
  const awaiting = (res.data?.items ?? []).filter((b) => uiStatus(b) === 'awaiting').length;

  return (
    <div>
      <div className={s.toolbar}>
        <div className={s.selectSm}>
          <Select label={t('dash.filter.period')} value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            <option value="today">{t('dash.filter.today')}</option>
            <option value="week">{t('dash.filter.week')}</option>
            <option value="past">{t('dash.filter.past')}</option>
          </Select>
        </div>
        {masters.length > 1 && (
          <div className={s.selectSm}>
            <Select label={t('dash.master')} value={masterId} onChange={(e) => setMasterId(e.target.value)}>
              <option value="">{t('dash.allMasters')}</option>
              {masters.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          </div>
        )}
        <div className={s.selectSm}>
          <Select label={t('dash.filter.status')} value={status} onChange={(e) => setStatus(e.target.value as UiStatus | '')}>
            <option value="">{t('dash.filter.allStatus')}</option>
            <option value="awaiting">{t('dash.filter.awaiting')}{awaiting ? ` (${awaiting})` : ''}</option>
            {(['confirmed', 'completed', 'no_show', 'cancelled'] as const).map((k) => <option key={k} value={k}>{t(`dash.status.${k}` as TKey)}</option>)}
          </Select>
        </div>
      </div>

      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading && !res.data ? (
        <div className={s.rows}>{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={72} r={12} />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon="list" title={t('dash.emptyBookings')} text={t('dash.emptyBookingsText')} />
      ) : (
        <ul className={s.rows}>
          {items.map((b) => (
            <li key={b.id} className={cx(s.brow, uiStatus(b) === 'awaiting' && s.awaitingRow)}>
              <div className={s.btime}>
                <b>{formatTime(b.starts_at)}</b>
                <span>{period === 'today' ? `–${formatTime(b.ends_at)}` : formatDayLabel(parseIso(b.starts_at).date, t)}</span>
              </div>
              <div className={s.binfo}>
                <b>{b.client_name} <StatusBadge b={b} /></b>
                <span>{l(b.service.name)} · {b.master.name}</span>
                <span>
                  <a href={`tel:${b.phone}`}>{displayPhone(b.phone)}</a> · {formatPrice(b.price)}
                  {b.prepaid && <> · <Badge tone="accent">{t('dash.prepaid', { amount: formatPrice(b.prepaid_amount) })}</Badge></>}
                  {' · '}{t(`dash.source.${b.source}` as TKey)}
                </span>
              </div>
              <div className={s.bactions}><BookingActions b={b} onChange={replace} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
