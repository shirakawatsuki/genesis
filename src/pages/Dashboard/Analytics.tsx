import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api';
import type { AnalyticsScope, DayKind, Evidence, Forecast, MonthDay, Recommendation } from '@/api/remote/analytics';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { Button, ErrorState, Icon, Skeleton, Tabs } from '@/components/ui';
import { BarChart } from '@/components/charts/BarChart';
import { addDays, dayOfMonth, todayKey } from '@/lib/dates';
import { formatDate, formatPrice } from '@/lib/format';
import { cx } from '@/lib/cx';
import d from './dash.module.css';
import s from './analytics.module.css';

type Tab = 'overview' | 'finance' | 'clients' | 'masters' | 'month';
type TFn = ReturnType<typeof useT>['t'];

/** Последовательная шкала одного оттенка (синий, светлый → тёмный) для календаря месяца */
const SEQ = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac'];

const pct = (v: number | null | undefined, digits = 0) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(digits)}%`);
const signed = (v: number | null | undefined) => (v === null || v === undefined ? null : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v * 100))}%`);
const num = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1)).replace('.', ',');

interface Props {
  scope?: AnalyticsScope;
  /** мастер салона: свои записи, без акций и управления командой */
  staff?: boolean;
  /** ссылки рекомендаций на разделы кабинета (в кабинете администратора их нет) */
  links?: boolean;
}

export function Analytics({ scope = {}, staff = false, links = true }: Props) {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>('overview');
  const items: Array<{ value: Tab; label: string }> = [
    { value: 'overview', label: t('an.tab.overview') },
    { value: 'finance', label: t('an.tab.finance') },
    { value: 'clients', label: t('an.tab.clients') },
    { value: 'masters', label: t(staff ? 'an.tab.me' : 'an.tab.masters') },
    { value: 'month', label: t('an.tab.month') },
  ];
  const key = `${scope.scope ?? ''}:${scope.city ?? ''}`;
  return (
    <div>
      <div className={d.toolbar}>
        <Tabs aria-label={t('an.title')} value={tab} onChange={setTab} items={items} />
      </div>
      {tab === 'overview' && <Overview key={key} scope={scope} links={links} promo={!staff} />}
      {tab === 'finance' && <FinanceTab key={key} scope={scope} />}
      {tab === 'clients' && <ClientsTab key={key} scope={scope} />}
      {tab === 'masters' && <MastersTab key={key} scope={scope} />}
      {tab === 'month' && <MonthTab key={key} scope={scope} links={links} promo={!staff} />}
    </div>
  );
}

// ---------------------------------------------------------------- общие кусочки

function Loading({ tiles = 4 }: { tiles?: number }) {
  return (
    <>
      <div className={cx(d.kpis, s.kpiRow)}>{Array.from({ length: tiles }, (_, i) => <Skeleton key={i} h={100} r={12} />)}</div>
      <Skeleton h={260} r={18} />
    </>
  );
}

function Card({ title, children, wide, aside }: { title: string; children: ReactNode; wide?: boolean; aside?: ReactNode }) {
  return (
    <section className={d.chartCard} style={wide ? { gridColumn: '1 / -1' } : undefined}>
      <div className={d.chartHead}><h2>{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

function Kpi({ label, value, hint, delta, hero, invert }: { label: string; value: string; hint?: string; delta?: number | null; hero?: boolean; invert?: boolean }) {
  const sd = signed(delta);
  const good = delta !== null && delta !== undefined && (invert ? delta < 0 : delta > 0);
  return (
    <div className={cx(d.kpi, hero && d.hero)}>
      <span>{label}</span>
      <b>{value}</b>
      {(sd || hint) && (
        <small>
          {sd && <em className={cx(s.delta, delta !== 0 && (good ? s.up : s.down))}>{sd}</em>} {hint}
        </small>
      )}
    </div>
  );
}

function ChartOrTable({ title, chart, head, rows, wide }: { title: string; chart: ReactNode; head: string[]; rows: string[][]; wide?: boolean }) {
  const { t } = useT();
  const [table, setTable] = useState(false);
  return (
    <Card title={title} wide={wide} aside={<Tabs aria-label={title} value={table ? 'table' : 'chart'} onChange={(v) => setTable(v === 'table')} items={[{ value: 'chart', label: t('dash.stats.chart') }, { value: 'table', label: t('dash.stats.table') }]} />}>
      {table ? <Table head={head} rows={rows} /> : chart}
    </Card>
  );
}

function Table({ head, rows, max = 260 }: { head: string[]; rows: Array<Array<ReactNode>>; max?: number }) {
  return (
    <div className={s.tableWrap} style={{ maxHeight: max }}>
      <table className={d.dataTable}>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Meter({ value, second, label }: { value: number; second?: number; label: string }) {
  return (
    <span className={s.meter} role="img" aria-label={label}>
      {second !== undefined && <i className={s.meterGhost} style={{ width: `${Math.min(1, second) * 100}%` }} />}
      <i style={{ width: `${Math.min(1, value) * 100}%` }} />
    </span>
  );
}

function evValue(e: Evidence, t: TFn, l: ReturnType<typeof useT>['l']): string {
  if (e.value === null || e.value === undefined) return '—';
  switch (e.fmt) {
    case 'pct': return typeof e.value === 'number' && e.key.match(/vs_|change|growth|difference/) ? signed(e.value) ?? '—' : pct(Number(e.value));
    case 'money': return formatPrice(Number(e.value));
    case 'num': return num(Number(e.value));
    case 'date': return formatDate(String(e.value));
    case 'weekday': return t(`wd.long.${e.value}` as TKey);
    case 'text': return e.key === 'source' ? t(`an.source.${e.value}` as TKey) : String(e.value);
    default: return String(typeof e.value === 'object' ? l(e.value) : e.value);
  }
}

function recVars(r: Recommendation, t: TFn, l: ReturnType<typeof useT>['l']): Record<string, string | number> {
  const p = r.params;
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(p)) {
    if (k === 'weekday') out[k] = t(`wd.acc.${v}` as TKey);
    else if (k === 'holiday') out[k] = t(`holiday.${v}` as TKey);
    else if (k === 'date' || k === 'from' || k === 'to') out[k] = formatDate(String(v));
    else if (v && typeof v === 'object') out[k] = l(v as never);
    else out[k] = v as string | number;
  }
  return out;
}

const ACTION_ROUTE: Record<string, string> = {
  schedule: '/dashboard/schedule',
  clients: '/dashboard/clients',
  prepay: '/dashboard/services',
  services: '/dashboard/services',
};

/** Рекомендация «запустить акцию» открывает форму акции с подставленными датами и скидкой */
function promoRoute(r: Recommendation): string {
  const q = new URLSearchParams({ new: '1' });
  const p = r.params as Record<string, unknown>;
  if (typeof p.from === 'string') q.set('from', p.from);
  if (typeof p.to === 'string') q.set('to', p.to);
  if (typeof p.date === 'string') {
    // праздник: акция на неделю до него включительно
    const d = new Date(`${p.date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 6);
    q.set('from', d.toISOString().slice(0, 10));
    q.set('to', p.date);
  }
  if (typeof p.discount === 'number') q.set('discount', String(p.discount));
  if (typeof p.weekday === 'number') q.set('weekday', String(p.weekday));
  return `/dashboard/promotions?${q.toString()}`;
}

function RecList({ items, links, promo = true }: { items: Recommendation[]; links: boolean; promo?: boolean }) {
  const { t, l } = useT();
  const nav = useNavigate();
  if (!items.length) return <p className="muted">{t('an.rec.none')}</p>;
  return (
    <ul className={s.recs}>
      {items.map((r, i) => {
        const vars = recVars(r, t, l);
        const route = links && r.action ? (r.action === 'promotion' ? (promo ? promoRoute(r) : undefined) : ACTION_ROUTE[r.action]) : undefined;
        return (
          <li key={`${r.kind}-${i}`} className={cx(s.rec, r.priority === 1 && s.recTop)}>
            <div className={s.recHead}>
              <Icon name={r.priority === 1 ? 'sparkles' : 'info'} size={18} />
              <h3>{t(`rec.${r.kind}.title` as TKey, vars)}</h3>
            </div>
            <p>{t(`rec.${r.kind}.text` as TKey, vars)}</p>
            <dl className={s.evidence}>
              {r.evidence.map((e, j) => (
                <div key={j}>
                  <dt>{t(`ev.${e.key}` as TKey)}</dt>
                  <dd>{evValue(e, t, l)}{e.note !== undefined && <small> · {t('an.expectedShort', { n: num(e.note) })}</small>}</dd>
                </div>
              ))}
            </dl>
            {route && <Button size="sm" variant="ghost" onClick={() => nav(route)}>{t(`an.action.${r.action}` as TKey)} <Icon name="arrowRight" size={16} /></Button>}
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------- обзор: рекомендации и прогноз

function Overview({ scope, links, promo }: { scope: AnalyticsScope; links: boolean; promo: boolean }) {
  const { t } = useT();
  const fc = useAsync(() => api.analytics.forecast(scope), []);
  const recs = useAsync(() => api.analytics.recommendations(scope), []);
  if (fc.error) return <ErrorState message={fc.error.detail} onRetry={fc.reload} />;
  return (
    <>
      {fc.loading || !fc.data ? <Loading /> : <ForecastBlock fc={fc.data} platform={scope.scope === 'platform'} />}
      <div className={d.chartsGrid} style={{ marginTop: 14 }}>
        <Card title={t('an.rec.title')} wide>
          {recs.error ? <ErrorState message={recs.error.detail} onRetry={recs.reload} /> : recs.loading || !recs.data ? <Skeleton h={160} r={12} /> : <RecList items={recs.data.items} links={links} promo={promo} />}
        </Card>
      </div>
    </>
  );
}

function ForecastBlock({ fc, platform }: { fc: Forecast; platform: boolean }) {
  const { t, l, plural } = useT();
  const [allMasters, setAllMasters] = useState(false);
  const loads = fc.master_load ?? [];
  const shown = allMasters ? loads : loads.slice(0, 8);
  if (!fc.sufficient || !fc.next_month || fc.next_week.expected === undefined) {
    return (
      <div className={s.notice} role="status">
        <Icon name="info" size={20} />
        <div>
          <b>{t('an.fc.insufficient')}</b>
          <p>{t('an.fc.insufficientText', { days: fc.history_days, bookings: fc.history_bookings, needDays: fc.required.days, needBookings: fc.required.bookings })}</p>
          <p className="muted">{t('an.fc.bookedNextWeek', { n: fc.next_week.booked })}</p>
        </div>
      </div>
    );
  }
  const week = fc.next_week;
  const nm = fc.next_month;
  const avgLoad = fc.master_load?.length ? fc.master_load.reduce((a, m) => a + m.expected * m.work_hours, 0) / Math.max(1, fc.master_load.reduce((a, m) => a + m.work_hours, 0)) : null;
  const days = week.days as Array<Required<(typeof week.days)[number]>>;
  return (
    <>
      <div className={cx(d.kpis, s.kpiRow)}>
        <Kpi label={t('an.fc.week')} value={String(week.expected)} hint={t('an.fc.range', { low: week.low!, high: week.high!, booked: week.booked })} />
        <Kpi hero label={t('an.fc.revenue', { month: monthName(nm.month, t) })} value={formatPrice(nm.revenue)} hint={`${formatPrice(nm.revenue_low)} – ${formatPrice(nm.revenue_high)}`} />
        <Kpi label={t('an.fc.monthBookings')} value={String(nm.bookings)} hint={monthName(nm.month, t)} />
        {avgLoad !== null && <Kpi label={t('an.fc.load')} value={pct(avgLoad)} hint={t('an.fc.loadHint')} />}
      </div>
      <div className={d.chartsGrid}>
        <ChartOrTable
          title={t('an.fc.weekChart')}
          chart={<BarChart ariaLabel={`${t('an.fc.weekChart')}: ${week.expected}`} data={days.map((x) => ({ key: x.date, label: `${t(`weekday.short.${x.weekday}` as TKey)} ${dayOfMonth(x.date)}`, title: `${formatDate(x.date)} · ${t('an.fc.booked')}: ${x.booked} · ${x.low}–${x.high}`, value: x.expected }))} format={(v) => t('an.expectedShort', { n: num(v) })} formatTick={(v) => String(v)} />}
          head={[t('dash.stats.date'), t('an.fc.booked'), t('an.fc.expected'), t('an.fc.interval')]}
          rows={days.map((x) => [formatDate(x.date), String(x.booked), num(x.expected), `${num(x.low)}–${num(x.high)}`])}
        />
        <Card title={t('an.fc.masterLoad')}>
          <ul className={s.loadList}>
            {shown.map((m) => (
              <li key={m.master_id}>
                <span className={s.loadName}>{m.name}</span>
                <Meter value={m.booked} second={m.expected} label={`${m.name}: ${pct(m.booked)} / ${pct(m.expected)}`} />
                <b>{pct(m.expected)}</b>
              </li>
            ))}
          </ul>
          {loads.length > 8 && <Button size="sm" variant="link" onClick={() => setAllMasters(!allMasters)}>{allMasters ? t('an.showLess') : t('an.showAll', { n: loads.length })}</Button>}
          <p className={s.legend}><i className={s.swatch} /> {t('an.fc.loadBooked')} <i className={cx(s.swatch, s.swatchGhost)} /> {t('an.fc.loadExpected')}</p>
        </Card>
        <Card title={t('an.fc.lowDemand')}>
          {fc.low_demand && (fc.low_demand.weekdays.length || fc.low_demand.dates.length) ? (
            <>
              {fc.low_demand.weekdays.length > 0 && (
                <p>{fc.low_demand.weekdays.map((w) => `${t(`wd.long.${w.weekday}` as TKey)} (${signed(w.vs_avg)})`).join(', ')}</p>
              )}
              {fc.low_demand.dates.length > 0 && (
                <Table head={[t('dash.stats.date'), t('an.fc.booked'), t('an.fc.expected')]} rows={fc.low_demand.dates.map((x) => [formatDate(x.date), String(x.booked), num(x.expected)])} max={180} />
              )}
            </>
          ) : <p className="muted">{t('an.fc.noLow')}</p>}
        </Card>
        <Card title={t('an.fc.topServices')}>
          <Table
            head={[t('an.col.service'), t('an.col.lastN', { n: fc.top_services?.[0]?.window_days ?? 28 }), t('an.col.growth'), t('an.col.next30')]}
            rows={(fc.top_services ?? []).map((x) => [platform ? `${l(x.name)} · ${x.owner}` : l(x.name), String(x.last), signed(x.growth) ?? '—', plural(x.expected_30, 'plural.bookings')])}
          />
        </Card>
      </div>
      <p className={s.method}>
        <Icon name="info" size={14} /> {t('an.fc.method', { days: fc.history_days, bookings: fc.history_bookings })}{' '}
        {fc.limitations.map((x) => t(`an.lim.${x}` as TKey)).join(' ')}
      </p>
    </>
  );
}

function monthName(ym: string, t: TFn): string {
  const [y, m] = ym.split('-');
  return `${t(`an.month.${Number(m)}` as TKey)} ${y}`;
}

// ---------------------------------------------------------------- финансы

const PERIODS = { '7': 7, '30': 30, '90': 90, '365': 365 } as const;
type PeriodKey = keyof typeof PERIODS;

function FinanceTab({ scope }: { scope: AnalyticsScope }) {
  const { t, l, plural } = useT();
  const platform = scope.scope === 'platform';
  const [period, setPeriod] = useState<PeriodKey>('30');
  const defaultGroup = period === '365' ? 'month' : period === '90' ? 'week' : 'day';
  const [groupSel, setGroup] = useState<'day' | 'week' | 'month' | null>(null);
  const group = groupSel ?? defaultGroup;
  const to = todayKey();
  const from = addDays(to, -(PERIODS[period] - 1));
  const res = useAsync(() => api.analytics.finance({ ...scope, from, to, group }), [from, to, group]);
  const f = res.data;
  const label = (k: string) => (group === 'month' ? monthName(k, t) : group === 'week' ? `${formatDate(k)}` : formatDate(k));
  const short = (k: string) => (group === 'month' ? t(`an.monthShort.${Number(k.slice(5, 7))}` as TKey) : String(dayOfMonth(k)));
  return (
    <div>
      <div className={d.toolbar}>
        <Tabs aria-label={t('dash.stats.period')} value={period} onChange={(v) => { setPeriod(v); setGroup(null); }} items={(Object.keys(PERIODS) as PeriodKey[]).map((k) => ({ value: k, label: t(`an.period.${k}` as TKey) }))} />
        <Tabs aria-label={t('an.group')} value={group} onChange={setGroup} items={(['day', 'week', 'month'] as const).map((g) => ({ value: g, label: t(`an.group.${g}` as TKey) }))} />
        <span className="muted" style={{ fontSize: 13.5 }}>{formatDate(from)} — {formatDate(to)}</span>
      </div>
      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading || !f ? <Loading tiles={5} /> : (
        <>
          <div className={cx(d.kpis, s.kpiRow)}>
            <Kpi hero label={t('dash.stats.revenue')} value={formatPrice(f.totals.revenue)} delta={f.change.revenue} hint={t('an.vsPrev')} />
            <Kpi label={t('dash.stats.avg')} value={formatPrice(f.totals.avg_check)} delta={f.change.avg_check} hint={t('an.vsPrev')} />
            <Kpi label={t('an.completed')} value={String(f.totals.completed)} delta={f.change.completed} hint={t('an.vsPrev')} />
            <Kpi label={t('dash.stats.noShow')} value={String(f.totals.no_show)} delta={f.change.no_show} invert hint={t('an.prepayKept', { sum: formatPrice(f.totals.prepay_kept) })} />
            <Kpi label={t('an.expected')} value={formatPrice(f.totals.expected)} hint={t('an.expectedHint')} />
          </div>
          <p className={s.method}>{t('an.prevPeriod', { from: formatDate(f.previous.from), to: formatDate(f.previous.to), revenue: formatPrice(f.previous_totals.revenue) })}{f.previous_partial && <b> {t('an.prevPartial')}</b>}</p>
          <div className={d.chartsGrid}>
            <ChartOrTable
              wide
              title={t('dash.stats.revenueByDay').replace(/ по дням| күн бойынша| by day/i, '')}
              chart={<BarChart ariaLabel={`${t('dash.stats.revenue')}: ${formatPrice(f.totals.revenue)}`} data={f.series.map((x) => ({ key: x.key, label: short(x.key), title: `${label(x.key)} · ${plural(x.completed, 'plural.bookings')}`, value: x.revenue }))} format={formatPrice} />}
              head={[t('dash.stats.date'), t('dash.stats.revenue'), t('an.completed'), t('dash.stats.avg')]}
              rows={f.series.map((x) => [label(x.key), formatPrice(x.revenue), String(x.completed), x.avg_check ? formatPrice(x.avg_check) : '—'])}
            />
            <Card title={t('dash.stats.top')}>
              <TopBars rows={f.top_services.map((x) => ({ key: x.service_id, label: platform ? `${l(x.name)} · ${x.owner}` : l(x.name), sub: `${x.count}× · ${t('dash.stats.avg').toLowerCase()} ${formatPrice(x.avg_check)}`, value: x.revenue, share: x.share }))} />
            </Card>
            <Card title={t('an.categories')}>
              <TopBars rows={f.categories.map((x) => ({ key: x.category, label: t(`cat.${x.category}` as TKey), sub: `${x.count}×`, value: x.revenue, share: x.share }))} />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function TopBars({ rows }: { rows: Array<{ key: string; label: string; sub: string; value: number; share: number }> }) {
  const { t } = useT();
  if (!rows.length) return <p className="muted">{t('an.empty')}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className={d.top}>
      {rows.map((x) => (
        <li key={x.key} className={d.topRow}>
          <span>{x.label} · <span className="muted">{x.sub}</span></span>
          <b>{formatPrice(x.value)} <span className="muted" style={{ fontWeight: 500 }}>{pct(x.share)}</span></b>
          <span className={d.topBar} aria-hidden="true"><i style={{ width: `${(x.value / max) * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- клиенты

function ClientsTab({ scope }: { scope: AnalyticsScope }) {
  const { t } = useT();
  const [period, setPeriod] = useState<PeriodKey>('30');
  const to = todayKey();
  const from = addDays(to, -(PERIODS[period] - 1));
  const res = useAsync(() => api.analytics.clients({ ...scope, from, to }), [from, to]);
  const c = res.data;
  return (
    <div>
      <div className={d.toolbar}>
        <Tabs aria-label={t('dash.stats.period')} value={period} onChange={setPeriod} items={(Object.keys(PERIODS) as PeriodKey[]).map((k) => ({ value: k, label: t(`an.period.${k}` as TKey) }))} />
      </div>
      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading || !c ? <Loading tiles={5} /> : (
        <>
          <div className={cx(d.kpis, s.kpiRow)}>
            <Kpi hero label={t('an.cl.clients')} value={String(c.clients)} hint={t('an.cl.split', { n: c.new, r: c.returning })} />
            <Kpi label={t('an.cl.returning')} value={pct(c.returning_share)} hint={t('an.cl.perClient', { n: num(c.visits_per_client) })} />
            <Kpi label={t('an.cl.interval')} value={c.avg_days_between_visits !== null ? t('an.days', { n: num(c.avg_days_between_visits) }) : '—'} hint={c.avg_days_between_visits === null ? t('an.cl.intervalNone') : undefined} />
            <Kpi label={t('an.cl.cancelRate')} value={pct(c.cancel_rate, 1)} hint={t('an.cl.cancelBy', { c: c.cancelled_by.client, m: c.cancelled_by.master })} />
            <Kpi label={t('dash.stats.noShow')} value={pct(c.no_show_rate, 1)} hint={String(c.no_show)} />
          </div>
          <div className={d.chartsGrid}>
            <Card title={t('an.cl.frequency')}>
              <TopCounts rows={c.frequency.map((f) => ({ key: f.visits, label: t(`an.cl.freq.${f.visits}` as TKey), value: f.clients }))} />
              <p className={s.method}>{t('an.cl.lapsed', { n: c.lapsed, sum: formatPrice(c.lapsed_spent) })}</p>
            </Card>
            <Card title={t('an.cl.top')}>
              <Table head={[t('an.col.client'), t('an.col.visits'), t('an.col.spent')]} rows={c.top_clients.map((x) => [x.name, String(x.visits), formatPrice(x.spent)])} />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function TopCounts({ rows }: { rows: Array<{ key: string; label: string; value: number }> }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className={d.top}>
      {rows.map((x) => (
        <li key={x.key} className={d.topRow}>
          <span>{x.label}</span>
          <b>{x.value}</b>
          <span className={d.topBar} aria-hidden="true"><i style={{ width: `${(x.value / max) * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- мастера

function MastersTab({ scope }: { scope: AnalyticsScope }) {
  const { t } = useT();
  const [period, setPeriod] = useState<PeriodKey>('30');
  const to = todayKey();
  const from = addDays(to, -(PERIODS[period] - 1));
  const res = useAsync(() => api.analytics.masters({ ...scope, from, to }), [from, to]);
  const m = res.data;
  return (
    <div>
      <div className={d.toolbar}>
        <Tabs aria-label={t('dash.stats.period')} value={period} onChange={setPeriod} items={(Object.keys(PERIODS) as PeriodKey[]).map((k) => ({ value: k, label: t(`an.period.${k}` as TKey) }))} />
      </div>
      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading || !m ? <Loading tiles={3} /> : (
        <>
          <div className={cx(d.kpis, s.kpiRow)}>
            <Kpi hero label={t('an.ms.load')} value={pct(m.load)} hint={t('an.ms.loadHint')} />
            <Kpi label={t('an.ms.free')} value={t('an.hours', { n: num(m.free_hours) })} />
            <Kpi label={t('dash.stats.revenue')} value={formatPrice(m.masters.reduce((a, x) => a + x.revenue, 0))} />
          </div>
          <Card title={t('an.ms.table')} wide>
            <Table
              max={520}
              head={[t('an.col.master'), t('an.ms.load'), t('dash.stats.revenue'), t('an.col.perHour'), t('an.completed'), t('dash.stats.noShow'), t('an.ms.free'), t('an.ms.busiest')]}
              rows={m.masters.map((x) => [
                <span key="n" className={s.loadName}>{x.name}</span>,
                <span key="l" className={s.loadCell}><Meter value={x.load} label={`${x.name}: ${pct(x.load)}`} /> {pct(x.load)}</span>,
                formatPrice(x.revenue),
                x.revenue_per_hour ? formatPrice(x.revenue_per_hour) : '—',
                String(x.completed),
                pct(x.no_show_rate),
                t('an.hours', { n: num(x.free_hours) }),
                x.busiest_weekday ? t(`wd.long.${x.busiest_weekday}` as TKey) : '—',
              ])}
            />
          </Card>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- месяц: выходные и праздники

function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const k = y * 12 + (m - 1) + n;
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`;
}

function MonthTab({ scope, links, promo }: { scope: AnalyticsScope; links: boolean; promo: boolean }) {
  const { t } = useT();
  const [ym, setYm] = useState(todayKey().slice(0, 7));
  const res = useAsync(() => api.analytics.month({ ...scope, month: ym }), [ym]);
  const mo = res.data;
  const kinds: DayKind[] = ['weekday', 'weekend', 'pre_holiday', 'holiday'];
  return (
    <div>
      <div className={d.toolbar}>
        <div className={s.monthNav}>
          <Button size="sm" variant="ghost" aria-label={t('an.mo.prev')} onClick={() => setYm(shiftMonth(ym, -1))}><Icon name="chevronLeft" size={18} /></Button>
          <b>{monthName(ym, t)}</b>
          <Button size="sm" variant="ghost" aria-label={t('an.mo.next')} onClick={() => setYm(shiftMonth(ym, 1))}><Icon name="chevronRight" size={18} /></Button>
        </div>
        {mo && <span className="muted" style={{ fontSize: 13.5 }}>{t(`an.mo.basis.${mo.basis}` as TKey)}</span>}
      </div>
      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading || !mo ? <Loading tiles={3} /> : (
        <>
          <div className={cx(d.kpis, s.kpiRow)}>
            <Kpi hero label={t('dash.stats.revenue')} value={formatPrice(mo.totals.revenue)} hint={mo.totals.expected ? t('an.mo.expected', { sum: formatPrice(mo.totals.expected) }) : undefined} />
            <Kpi label={t('dash.stats.bookings')} value={String(mo.totals.bookings)} hint={mo.forecast_bookings !== null && mo.basis !== 'actual' ? t('an.mo.forecast', { n: mo.forecast_bookings }) : undefined} />
            <Kpi label={t('an.mo.holidays')} value={String(mo.holidays.length)} hint={mo.holidays.map((h) => t(`holiday.${h.code}` as TKey)).join(', ') || undefined} />
          </div>
          <div className={d.chartsGrid}>
            <Card title={t('an.mo.calendar')}>
              <MonthCalendar days={mo.days} />
            </Card>
            <Card title={t('an.mo.compare')}>
              <Table
                head={[t('an.mo.dayType'), t('an.mo.days'), t('an.mo.avgBookings'), t('an.mo.avgRevenue'), t('an.ms.load')]}
                rows={kinds.map((k) => {
                  const g = mo.groups[k];
                  const h = mo.history_profile[k];
                  return [
                    t(`an.kind.${k}` as TKey),
                    String(g.days),
                    g.bookings_avg !== null ? num(g.bookings_avg) : h?.bookings_avg != null ? `${num(h.bookings_avg)}*` : '—',
                    g.revenue_avg !== null ? formatPrice(g.revenue_avg) : '—',
                    pct(g.load_avg),
                  ];
                })}
              />
              <p className={s.method}>{t('an.mo.compareNote')}</p>
              {mo.top_days.length > 0 && (
                <>
                  <h3 className={s.subhead}>{t('an.mo.topDays')}</h3>
                  <Table head={[t('dash.stats.date'), t('an.mo.dayType'), t('dash.stats.revenue')]} rows={mo.top_days.map((x) => [formatDate(x.date), t(`an.kind.${x.kind}` as TKey), formatPrice(x.revenue)])} max={200} />
                </>
              )}
            </Card>
            <Card title={t('an.mo.insights')} wide>
              <RecList items={mo.insights} links={links} promo={promo} />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function MonthCalendar({ days }: { days: MonthDay[] }) {
  const { t } = useT();
  const val = (x: MonthDay) => (x.past ? x.bookings : Math.max(x.bookings, x.forecast ?? 0));
  const max = Math.max(1, ...days.map(val));
  const lead = (days[0]?.weekday ?? 1) - 1;
  const cells = useMemo(() => [...Array.from({ length: lead }, () => null), ...days], [days, lead]);
  return (
    <>
      <div className={s.calHead} aria-hidden="true">{[1, 2, 3, 4, 5, 6, 7].map((w) => <span key={w}>{t(`weekday.short.${w}` as TKey)}</span>)}</div>
      <ol className={s.cal}>
        {cells.map((x, i) => {
          if (!x) return <li key={`e${i}`} className={s.calEmpty} aria-hidden="true" />;
          const v = val(x);
          const step = v <= 0 ? -1 : Math.min(SEQ.length - 1, Math.floor((v / max) * SEQ.length - 1e-9));
          const bg = step < 0 ? undefined : SEQ[step];
          const future = !x.past && x.forecast !== null && x.forecast > x.bookings;
          const title = [
            formatDate(x.date),
            t(`an.kind.${x.kind}` as TKey) + (x.holiday ? ` · ${t(`holiday.${x.holiday}` as TKey)}` : ''),
            `${t('dash.stats.bookings')}: ${x.bookings}`,
            future ? t('an.expectedShort', { n: num(x.forecast!) }) : '',
            x.load !== null ? `${t('an.ms.load')}: ${pct(x.load)}` : '',
          ].filter(Boolean).join(' · ');
          return (
            <li key={x.date} className={cx(s.calDay, step >= 3 && s.calDark, future && s.calFuture, (x.kind === 'holiday' || x.kind === 'weekend') && s.calOff)} style={bg ? { background: bg } : undefined} title={title} aria-label={title}>
              <span className={s.calNum}>{dayOfMonth(x.date)}</span>
              <b>{v ? num(Math.round(v * 10) / 10) : ''}</b>
              {x.kind === 'holiday' && <i className={s.calDot} aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
      <div className={s.calLegend}>
        <span>{t('an.mo.fewer')}</span>
        {SEQ.map((c) => <i key={c} style={{ background: c }} />)}
        <span>{t('an.mo.more')}</span>
        <span className={s.calLegendItem}><i className={s.calDot} /> {t('an.kind.holiday')}</span>
        <span className={s.calLegendItem}><i className={s.calFutureSwatch} /> {t('an.mo.forecastCell')}</span>
      </div>
    </>
  );
}

/** Страница «Аналитика» кабинета: с сервером — полная аналитика, в демо без сервера — честная заглушка и простая статистика. */
export default function AnalyticsPage({ staff, fallback }: { staff?: boolean; fallback: ReactNode }) {
  const { t } = useT();
  if (!api.analytics.available()) {
    return (
      <>
        <div className={s.notice} role="status" style={{ marginBottom: 16 }}>
          <Icon name="info" size={20} />
          <div><b>{t('an.demoTitle')}</b><p>{t('an.demoText')}</p></div>
        </div>
        {fallback}
      </>
    );
  }
  return <Analytics staff={staff} />;
}
