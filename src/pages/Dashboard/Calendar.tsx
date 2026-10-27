import { useEffect, useMemo, useState } from 'react';
import { localize as l } from '@/lib/locale';
import { api } from '@/api';
import { useT } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { Button, EmptyState, ErrorState, Icon, Select, Skeleton, Tabs } from '@/components/ui';
import { addDays, hhmmToMin, nextDays, nowAlmaty, parseIso, startOfWeek, todayKey, dayOfMonth } from '@/lib/dates';
import { formatDate, formatDayLabel, formatTime, weekdayShort } from '@/lib/format';
import { workingWindow } from '@/lib/slots';
import type { BookingExpanded } from '@/types';
import { useDash } from './context';
import { BookingModal, uiStatus } from './shared';
import s from './dash.module.css';
import { cx } from '@/lib/cx';

const HOUR = 60; // px на час

export default function Calendar() {
  const { t, plural } = useT();
  const { salon, masters, colorOf } = useDash();
  const isMobile = useIsMobile();
  const [view, setView] = useState<'day' | 'week'>('day');
  const [date, setDate] = useState(todayKey());
  const [masterId, setMasterId] = useState<string>('');
  const [open, setOpen] = useState<BookingExpanded | null>(null);

  useEffect(() => {
    if (isMobile && !masterId) setMasterId(masters[0]?.id ?? '');
  }, [isMobile]); // eslint-disable-line react-hooks/exhaustive-deps

  const from = view === 'day' ? date : startOfWeek(date);
  const to = view === 'day' ? date : addDays(from, 6);
  const res = useAsync(() => api.business.bookings({ from, to, master_id: masterId || undefined }), [from, to, masterId]);
  const items = res.data?.items ?? [];
  const replace = (b: BookingExpanded) => res.setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === b.id ? b : x)) } : d));

  const cols = masterId ? masters.filter((m) => m.id === masterId) : masters;
  const [startH, endH] = useMemo(() => {
    const starts = masters.map((m) => hhmmToMin(m.working_hours.start));
    const ends = masters.map((m) => hhmmToMin(m.working_hours.end));
    return [Math.floor(Math.min(...starts, 9 * 60) / 60), Math.ceil(Math.max(...ends, 20 * 60) / 60)];
  }, [masters]);
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
  const now = nowAlmaty();

  const shift = (n: number) => setDate((d) => addDays(d, view === 'day' ? n : n * 7));
  const label = view === 'day' ? formatDayLabel(date, t) : `${formatDate(from, t)} — ${formatDate(to, t)}`;

  return (
    <div>
      <div className={s.toolbar}>
        <Tabs aria-label={t('dash.nav.calendar')} value={view} onChange={setView} items={[{ value: 'day', label: t('dash.day') }, { value: 'week', label: t('dash.week') }]} />
        <Button size="sm" variant="secondary" iconOnly aria-label={t('dash.prev')} onClick={() => shift(-1)}><Icon name="chevronLeft" size={18} /></Button>
        <Button size="sm" variant="secondary" onClick={() => setDate(todayKey())}>{t('dash.today')}</Button>
        <Button size="sm" variant="secondary" iconOnly aria-label={t('dash.nextP')} onClick={() => shift(1)}><Icon name="chevronRight" size={18} /></Button>
        <span className={s.dateLabel} aria-live="polite">{label}</span>
        <span className={s.grow} />
        {/* у частного мастера выбирать некого */}
        {masters.length > 1 && (
          <div className={s.selectSm}>
            <Select label={t('dash.master')} hideLabel value={masterId} onChange={(e) => setMasterId(e.target.value)}>
              {!isMobile && <option value="">{t('dash.allMasters')}</option>}
              {masters.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          </div>
        )}
      </div>

      {!masterId && (
        <div className={s.legend} aria-hidden="true">
          {masters.map((m) => <span key={m.id}><i style={{ background: colorOf(m.id) }} />{m.name}</span>)}
        </div>
      )}

      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading && !res.data ? <Skeleton h={520} r={18} /> : view === 'day' ? (
        <div className={s.cal} role="region" aria-label={label} tabIndex={0}>
          <div className={s.calInner} style={{ gridTemplateColumns: `56px repeat(${cols.length}, minmax(140px, 1fr))` }}>
            <div className={s.calCorner} />
            {cols.map((m) => {
              const n = items.filter((b) => b.master_id === m.id && b.status !== 'cancelled').length;
              return (
                <div key={m.id} className={s.calColHead}>
                  <span className={s.dot} style={{ background: colorOf(m.id) }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name.split(' ')[0]}</span>
                  <small>{n}</small>
                </div>
              );
            })}
            <div className={s.calHours} aria-hidden="true">
              {hours.map((h) => <div key={h} className={s.calHour}>{h > startH ? `${h}:00` : ''}</div>)}
            </div>
            {cols.map((m) => {
              const win = workingWindow(m, salon, date);
              const top0 = startH * 60;
              const evs = items.filter((b) => b.master_id === m.id);
              return (
                <div key={m.id} className={s.calCol} style={{ height: hours.length * HOUR }}>
                  {!win ? (
                    <div className={s.calOff} style={{ top: 0, bottom: 0, display: 'grid', placeItems: 'center', color: 'var(--ink-soft)', fontWeight: 700, fontSize: 13 }}>{t('dash.dayOff')}</div>
                  ) : (
                    <>
                      {win.start > top0 && <div className={s.calOff} style={{ top: 0, height: win.start - top0 }} />}
                      {win.end < endH * 60 && <div className={s.calOff} style={{ top: win.end - top0, bottom: 0 }} />}
                    </>
                  )}
                  {evs.map((b) => {
                    const st = parseIso(b.starts_at).minutes;
                    const en = parseIso(b.ends_at).minutes;
                    const status = uiStatus(b);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className={cx(s.ev, s[status])}
                        style={{ top: st - top0 + 1, height: Math.max(26, en - st - 2), ['--c' as string]: colorOf(m.id) }}
                        onClick={() => setOpen(b)}
                        aria-label={`${formatTime(b.starts_at)}–${formatTime(b.ends_at)}, ${b.client_name}, ${l(b.service.name)}, ${t(`dash.status.${status}`)}`}
                      >
                        <b>{formatTime(b.starts_at)} {b.client_name}</b>
                        {en - st >= 45 && <span>{l(b.service.name)}</span>}
                      </button>
                    );
                  })}
                  {date === now.date && now.minutes > top0 && now.minutes < endH * 60 && <div className={s.nowLine} style={{ top: now.minutes - top0 }} aria-hidden="true" />}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className={s.week}>
          {nextDays(7, from).map((d) => {
            const list = items.filter((b) => b.starts_at.startsWith(d) && b.status !== 'cancelled');
            return (
              <section key={d} className={cx(s.wday, d === todayKey() && s.today)} aria-label={formatDayLabel(d, t)}>
                <div className={s.wdayHead}>
                  <span>{weekdayShort(d, t)}, {dayOfMonth(d)}</span>
                  <small>{plural(list.length, 'plural.bookings')}</small>
                </div>
                {list.length === 0 && <small className="muted">{t('dash.free')}</small>}
                {list.map((b) => {
                  const status = uiStatus(b);
                  return (
                    <button key={b.id} type="button" className={cx(s.ev, s.wev, s[status])} style={{ ['--c' as string]: colorOf(b.master_id) }} onClick={() => setOpen(b)}>
                      <b>{formatTime(b.starts_at)} · {b.client_name.split(' ')[0]}</b>
                      <span>{l(b.service.name)}</span>
                    </button>
                  );
                })}
              </section>
            );
          })}
        </div>
      )}
      {view === 'day' && res.data && items.length === 0 && <EmptyState icon="calendar" title={t('dash.noBookingsDay')} />}
      <BookingModal b={open} onClose={() => setOpen(null)} onChange={replace} />
    </div>
  );
}
