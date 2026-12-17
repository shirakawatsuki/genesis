import { useState } from 'react';
import { localize as l } from '@/lib/locale';
import { api } from '@/api';
import { useT } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { ErrorState, Skeleton, Tabs } from '@/components/ui';
import { BarChart } from '@/components/charts/BarChart';
import { addDays, dayOfMonth, todayKey } from '@/lib/dates';
import { formatDate, formatPrice } from '@/lib/format';
import type { BusinessStats } from '@/types';
import s from './dash.module.css';
import { cx } from '@/lib/cx';

import AnalyticsPage from './Analytics';
import { useDash } from './context';

export default function StatsRoute() {
  const { kind } = useDash();
  return <AnalyticsPage staff={kind === 'staff'} fallback={<Stats />} />;
}

function Stats() {
  const { t, plural } = useT();
  const [period, setPeriod] = useState<'7' | '30'>('30');
  const today = todayKey();
  const from = addDays(today, -(Number(period) - 1));
  const res = useAsync(() => api.business.stats({ from, to: today }), [from, today]);

  return (
    <div>
      <div className={s.toolbar}>
        <Tabs aria-label={t('dash.stats.period')} value={period} onChange={setPeriod} items={[{ value: '7', label: t('dash.stats.7') }, { value: '30', label: t('dash.stats.30') }]} />
        <span className="muted" style={{ fontSize: 13.5 }}>{formatDate(from, t)} — {formatDate(today, t)}</span>
      </div>
      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading || !res.data ? (
        <>
          <div className={s.kpis}>{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={100} r={12} />)}</div>
          <Skeleton h={280} r={18} />
        </>
      ) : (
        <StatsBody st={res.data} plural={plural} />
      )}
    </div>
  );
}

function StatsBody({ st, plural }: { st: BusinessStats; plural: ReturnType<typeof useT>['plural'] }) {
  const { t } = useT();
  const [tableA, setTableA] = useState(false);
  const [tableB, setTableB] = useState(false);
  const days = st.by_day.map((d) => ({ key: d.date, label: String(dayOfMonth(d.date)), title: formatDate(d.date, t), bookings: d.bookings, revenue: d.revenue }));
  const topMax = Math.max(1, ...st.top_services.map((x) => x.revenue));

  return (
    <>
      <div className={s.kpis}>
        <div className={s.kpi}><span>{t('dash.stats.bookings')}</span><b>{st.bookings_total}</b><small>{t('dash.stats.completedOf', { done: st.bookings_completed, cancel: st.bookings_cancelled })}</small></div>
        <div className={s.kpi}><span>{t('dash.stats.revenue')}</span><b>{formatPrice(st.revenue)}</b></div>
        <div className={s.kpi}><span>{t('dash.stats.noShow')}</span><b>{(st.no_show_rate * 100).toFixed(1)}%</b><small>{plural(st.bookings_no_show, 'plural.bookings')}</small></div>
        <div className={s.kpi}><span>{t('dash.stats.avg')}</span><b>{formatPrice(st.avg_check)}</b></div>
        <div className={cx(s.kpi, s.hero)}><span>{t('dash.stats.saved')}</span><b>{formatPrice(st.prepay_saved)}</b><small>{t('dash.stats.savedHint')}</small></div>
      </div>

      <div className={s.chartsGrid}>
        <section className={s.chartCard} aria-labelledby="ch-b">
          <div className={s.chartHead}>
            <h2 id="ch-b">{t('dash.stats.byDay')}</h2>
            <Tabs aria-label={t('dash.stats.byDay')} value={tableA ? 'table' : 'chart'} onChange={(v) => setTableA(v === 'table')} items={[{ value: 'chart', label: t('dash.stats.chart') }, { value: 'table', label: t('dash.stats.table') }]} />
          </div>
          {tableA ? <DataTable rows={days.map((d) => [d.title, String(d.bookings)])} head={[t('dash.stats.date'), t('dash.stats.bookings')]} /> : (
            <BarChart ariaLabel={`${t('dash.stats.byDay')}: ${st.bookings_total}`} data={days.map((d) => ({ key: d.key, label: d.label, title: d.title, value: d.bookings }))} format={(v) => plural(v, 'plural.bookings')} formatTick={(v) => String(v)} />
          )}
        </section>
        <section className={s.chartCard} aria-labelledby="ch-r">
          <div className={s.chartHead}>
            <h2 id="ch-r">{t('dash.stats.revenueByDay')}</h2>
            <Tabs aria-label={t('dash.stats.revenueByDay')} value={tableB ? 'table' : 'chart'} onChange={(v) => setTableB(v === 'table')} items={[{ value: 'chart', label: t('dash.stats.chart') }, { value: 'table', label: t('dash.stats.table') }]} />
          </div>
          {tableB ? <DataTable rows={days.map((d) => [d.title, formatPrice(d.revenue)])} head={[t('dash.stats.date'), t('dash.stats.revenue')]} /> : (
            <BarChart ariaLabel={`${t('dash.stats.revenueByDay')}: ${formatPrice(st.revenue)}`} data={days.map((d) => ({ key: d.key, label: d.label, title: d.title, value: d.revenue }))} format={formatPrice} />
          )}
        </section>
        <section className={s.chartCard} aria-labelledby="ch-t" style={{ gridColumn: '1 / -1' }}>
          <div className={s.chartHead}><h2 id="ch-t">{t('dash.stats.top')}</h2></div>
          <ul className={s.top}>
            {st.top_services.map((x) => (
              <li key={x.service_id} className={s.topRow}>
                <span>{l(x.name)} · <span className="muted">{x.count}×</span></span>
                <b>{formatPrice(x.revenue)}</b>
                <span className={s.topBar} aria-hidden="true"><i style={{ width: `${(x.revenue / topMax) * 100}%` }} /></span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div style={{ maxHeight: 220, overflowY: 'auto' }}>
      <table className={s.dataTable}>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
