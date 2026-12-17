import { useMemo, useState } from 'react';
import { localize as l } from '@/lib/locale';
import { useT, type TKey } from '@/i18n';
import { Select } from '@/components/ui';
import { addDays, parseIso, todayKey } from '@/lib/dates';
import { formatPrice } from '@/lib/format';
import type { BookingExpanded, Category } from '@/types';
import s from './HistoryFilters.module.css';

type Period = 'all' | '30' | '90' | '365';

/** Фильтры и итоги истории визитов клиента: период, категория, мастер, статус */
export function useHistoryFilters(items: BookingExpanded[]) {
  const [period, setPeriod] = useState<Period>('all');
  const [category, setCategory] = useState<'' | Category>('');
  const [master, setMaster] = useState('');
  const [status, setStatus] = useState<'' | 'completed' | 'no_show' | 'confirmed'>('');

  const filtered = useMemo(() => {
    const from = period === 'all' ? '' : addDays(todayKey(), -Number(period));
    return items.filter(
      (b) =>
        (!from || parseIso(b.starts_at).date >= from) &&
        (!category || b.service.category === category) &&
        (!master || b.master.id === master) &&
        (!status || b.status === status),
    );
  }, [items, period, category, master, status]);

  const options = useMemo(() => {
    const cats = [...new Set(items.map((b) => b.service.category))];
    const masters = [...new Map(items.map((b) => [b.master.id, b.master.name])).entries()];
    return { cats, masters };
  }, [items]);

  const summary = useMemo(() => {
    const done = filtered.filter((b) => b.status === 'completed');
    const spent = done.reduce((a, b) => a + b.price, 0);
    const count = new Map<string, { name: string; n: number }>();
    for (const b of done) {
      const c = count.get(b.master.id) ?? { name: b.master.name, n: 0 };
      c.n++;
      count.set(b.master.id, c);
    }
    const fav = [...count.values()].sort((a, b) => b.n - a.n)[0];
    const svc = new Map<string, { name: string; n: number }>();
    for (const b of done) {
      const c = svc.get(b.service.id) ?? { name: l(b.service.name), n: 0 };
      c.n++;
      svc.set(b.service.id, c);
    }
    const favSvc = [...svc.values()].sort((a, b) => b.n - a.n)[0];
    return { visits: done.length, spent, avg: done.length ? Math.round(spent / done.length) : 0, missed: filtered.filter((b) => b.status === 'no_show').length, fav, favSvc };
  }, [filtered]);

  return { filtered, summary, options, state: { period, setPeriod, category, setCategory, master, setMaster, status, setStatus } };
}

export function HistoryFilters({ h }: { h: ReturnType<typeof useHistoryFilters> }) {
  const { t } = useT();
  const { state: f, options, summary } = h;
  return (
    <div className={s.wrap}>
      <div className={s.filters}>
        <Select label={t('hist.period')} value={f.period} onChange={(e) => f.setPeriod(e.target.value as Period)}>
          <option value="all">{t('hist.period.all')}</option>
          <option value="30">{t('hist.period.30')}</option>
          <option value="90">{t('hist.period.90')}</option>
          <option value="365">{t('hist.period.365')}</option>
        </Select>
        {options.cats.length > 1 && (
          <Select label={t('dash.filter.category')} value={f.category} onChange={(e) => f.setCategory(e.target.value as Category | '')}>
            <option value="">{t('dash.filter.allCategories')}</option>
            {options.cats.map((c) => <option key={c} value={c}>{t(`cat.${c}` as TKey)}</option>)}
          </Select>
        )}
        {options.masters.length > 1 && (
          <Select label={t('dash.master')} value={f.master} onChange={(e) => f.setMaster(e.target.value)}>
            <option value="">{t('dash.allMasters')}</option>
            {options.masters.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </Select>
        )}
        <Select label={t('dash.filter.status')} value={f.status} onChange={(e) => f.setStatus(e.target.value as typeof f.status)}>
          <option value="">{t('dash.filter.allStatus')}</option>
          <option value="completed">{t('me.status.completed')}</option>
          <option value="no_show">{t('me.status.no_show')}</option>
          <option value="confirmed">{t('me.status.past')}</option>
        </Select>
      </div>
      <dl className={s.kpis}>
        <div><dt>{t('hist.visits')}</dt><dd>{summary.visits}</dd></div>
        <div><dt>{t('hist.spent')}</dt><dd>{formatPrice(summary.spent)}</dd></div>
        <div><dt>{t('hist.avg')}</dt><dd>{summary.avg ? formatPrice(summary.avg) : '—'}</dd></div>
        <div><dt>{t('hist.favMaster')}</dt><dd className={s.small}>{summary.fav ? `${summary.fav.name} × ${summary.fav.n}` : '—'}</dd></div>
        <div><dt>{t('hist.favService')}</dt><dd className={s.small}>{summary.favSvc ? `${summary.favSvc.name} × ${summary.favSvc.n}` : '—'}</dd></div>
      </dl>
    </div>
  );
}
