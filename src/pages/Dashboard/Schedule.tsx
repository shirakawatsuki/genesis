import { useState } from 'react';
import { MasterAvatar } from '@/components/cards/MasterAvatar';
import { localize as l } from '@/lib/locale';
import { Link } from 'react-router-dom';
import { api, toApiError } from '@/api';
import { useT, type TKey } from '@/i18n';
import { Button, Card, InlineError, Select, useToast } from '@/components/ui';
import { minToHHMM } from '@/lib/dates';
import type { Master, Schedule as ScheduleT } from '@/types';
import { useDash } from './context';
import s from './dash.module.css';

const TIMES = Array.from({ length: 33 }, (_, i) => minToHHMM(7 * 60 + i * 30)); // 07:00 … 23:00
const BREAKS = ['', '13:00-13:30', '13:00-14:00', '14:00-14:30', '14:00-15:00', '15:00-15:30'];

export default function Schedule() {
  const { t } = useT();
  const { masters, salon } = useDash();
  return (
    <div>
      <p className="muted" style={{ marginBottom: 16, fontSize: 14 }}>
        {t('dash.sch.text')}{' '}
        {salon ? (
          <Link to={`/${salon.city}/salon/${salon.id}`} style={{ color: 'var(--accent-dark)', fontWeight: 700 }}>{salon.name} →</Link>
        ) : masters[0] && (
          <Link to={`/${masters[0].city}/master/${masters[0].id}`} style={{ color: 'var(--accent-dark)', fontWeight: 700 }}>{masters[0].name} →</Link>
        )}
      </p>
      <div className={s.schGrid}>
        {masters.map((m) => <MasterSchedule key={m.id} master={m} />)}
      </div>
    </div>
  );
}

function MasterSchedule({ master }: { master: Master }) {
  const { t } = useT();
  const toast = useToast();
  const { reload } = useDash();
  const [days, setDays] = useState<number[]>(master.working_days);
  const [start, setStart] = useState(master.working_hours.start);
  const [end, setEnd] = useState(master.working_hours.end);
  const [brk, setBrk] = useState(master.break_hours ? `${master.break_hours.start}-${master.break_hours.end}` : '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setErr(null);
    const [bs, be] = brk ? brk.split('-') : [];
    const body: ScheduleT = { master_id: master.id, working_days: [...days].sort(), working_hours: { start, end }, break_hours: brk ? { start: bs, end: be } : null };
    try {
      await api.business.updateSchedule(body);
      toast.show(t('dash.sch.saved', { name: master.name.split(' ')[0] }), 'success');
      reload();
    } catch (e) {
      setErr(toApiError(e).detail);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card variant="white">
      <div className={s.schHead}>
        <MasterAvatar master={master} size={44} />
        <div><b>{master.name}</b><small>{l(master.role)}</small></div>
      </div>
      <span className={s.legendLbl} id={`days-${master.id}`}>{t('dash.sch.days')}</span>
      <div className={s.dayChips} role="group" aria-labelledby={`days-${master.id}`}>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]))}>
            {t(`weekday.short.${d}` as TKey)}
          </button>
        ))}
      </div>
      <div className={s.times}>
        <Select label={t('dash.sch.start')} value={start} onChange={(e) => setStart(e.target.value)}>{TIMES.map((x) => <option key={x}>{x}</option>)}</Select>
        <Select label={t('dash.sch.end')} value={end} onChange={(e) => setEnd(e.target.value)}>{TIMES.map((x) => <option key={x}>{x}</option>)}</Select>
      </div>
      <Select label={t('dash.sch.break')} value={brk} onChange={(e) => setBrk(e.target.value)}>
        {BREAKS.map((b) => <option key={b} value={b}>{b ? b.replace('-', ' — ') : t('dash.sch.noBreak')}</option>)}
      </Select>
      {err && <div style={{ marginTop: 10 }}><InlineError>{err}</InlineError></div>}
      <Button block variant="dark" style={{ marginTop: 14 }} onClick={save} loading={saving}>{t('common.save')}</Button>
    </Card>
  );
}
