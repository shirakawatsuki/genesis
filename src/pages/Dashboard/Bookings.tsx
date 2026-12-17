import { useMemo, useState } from 'react';
import { localize as l } from '@/lib/locale';
import { api } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { EmptyState, ErrorState, Input, Select, Skeleton, Badge } from '@/components/ui';
import { useDebounced } from '@/hooks/useDebounced';
import { ClientHistoryModal } from './ClientHistoryModal';
import { addDays, parseIso, todayKey } from '@/lib/dates';
import { formatDayLabel, formatPrice, formatTime } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import type { BookingExpanded, Category } from '@/types';
import { useDash } from './context';
import { BookingActions, StatusBadge, uiStatus, type UiStatus } from './shared';
import s from './dash.module.css';
import { cx } from '@/lib/cx';

type Period = 'today' | 'week' | 'past' | 'month' | 'custom';

export default function Bookings() {
  const { t } = useT();
  const { masters } = useDash();
  const [period, setPeriod] = useState<Period>('today');
  const [masterId, setMasterId] = useState('');
  const [history, setHistory] = useState<string | null>(null);
  const [status, setStatus] = useState<'' | UiStatus>('');
  const [category, setCategory] = useState<'' | Category>('');
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 300);
  const today = todayKey();
  const [cFrom, setCFrom] = useState(addDays(today, -30));
  const [cTo, setCTo] = useState(today);
  const range =
    period === 'today' ? [today, today] : period === 'week' ? [today, addDays(today, 6)] : period === 'past' ? [addDays(today, -14), today] : period === 'month' ? [addDays(today, -30), today] : [cFrom, cTo < cFrom ? cFrom : cTo];
  const res = useAsync(
    () => api.business.bookings({ from: range[0], to: range[1], master_id: masterId || undefined, category: category || undefined, q: query || undefined }),
    [range[0], range[1], masterId, category, query],
  );
  const { masters: allMasters } = useDash();
  const categories = useMemo(() => [...new Set(allMasters.flatMap((m) => m.categories))] as Category[], [allMasters]);
  const backwards = period === 'past' || period === 'month' || period === 'custom';
  const replace = (b: BookingExpanded) => res.setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === b.id ? b : x)) } : d));

  const items = useMemo(() => {
    let list = res.data?.items ?? [];
    if (status) list = list.filter((b) => uiStatus(b) === status);
    return backwards ? [...list].reverse() : list;
  }, [res.data, status, backwards]);
  const sum = items.filter((b) => b.status === 'completed').reduce((a, b) => a + b.price, 0);
  const awaiting = (res.data?.items ?? []).filter((b) => uiStatus(b) === 'awaiting').length;

  return (
    <div>
      <div className={s.toolbar}>
        <div className={s.selectSm}>
          <Select label={t('dash.filter.period')} value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            <option value="today">{t('dash.filter.today')}</option>
            <option value="week">{t('dash.filter.week')}</option>
            <option value="past">{t('dash.filter.past')}</option>
            <option value="month">{t('dash.filter.month')}</option>
            <option value="custom">{t('dash.filter.custom')}</option>
          </Select>
        </div>
        {period === 'custom' && (
          <>
            <div className={s.selectSm}><Input type="date" label={t('dash.off.from')} value={cFrom} onChange={(e) => setCFrom(e.target.value)} /></div>
            <div className={s.selectSm}><Input type="date" label={t('dash.off.to')} value={cTo} min={cFrom} onChange={(e) => setCTo(e.target.value)} /></div>
          </>
        )}
        {categories.length > 1 && (
          <div className={s.selectSm}>
            <Select label={t('dash.filter.category')} value={category} onChange={(e) => setCategory(e.target.value as Category | '')}>
              <option value="">{t('dash.filter.allCategories')}</option>
              {categories.map((c) => <option key={c} value={c}>{t(`cat.${c}` as TKey)}</option>)}
            </Select>
          </div>
        )}
        <div className={s.grow} style={{ minWidth: 200 }}>
          <Input label={t('dash.clients.search')} icon="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('dash.clients.search')} />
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

      {res.data && items.length > 0 && (
        <p className="muted" style={{ fontSize: 13.5, marginBottom: 12 }}>{t('dash.filter.summary', { n: items.length, sum: formatPrice(sum) })}</p>
      )}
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
                <b><button type="button" className={s.nameBtn} onClick={() => setHistory(b.phone)}>{b.client_name}</button> <StatusBadge b={b} /></b>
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
      <ClientHistoryModal phone={history} onClose={() => setHistory(null)} />
    </div>
  );
}
