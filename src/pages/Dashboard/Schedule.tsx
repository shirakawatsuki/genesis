import { useState } from 'react';
import { MasterAvatar } from '@/components/cards/MasterAvatar';
import { localize as l } from '@/lib/locale';
import { Link } from 'react-router-dom';
import { api, toApiError } from '@/api';
import { useT, type TKey } from '@/i18n';
import { Button, Card, ErrorState, Icon, InlineError, Input, PhoneInput, Select, Switch, useToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { formatDayLabel } from '@/lib/format';
import { formatPhoneInput, validateKzPhone } from '@/lib/phone';
import { addDays, hhmmToMin, minToHHMM, parseIso, toIso, todayKey } from '@/lib/dates';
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
      {api.auth.required && <TimeOffCard />}
    </div>
  );
}

/** Закрытое время: выходной, отпуск, личные дела — клиенты не смогут записаться на эти часы */
function TimeOffCard() {
  const { t } = useT();
  const toast = useToast();
  const { masters } = useDash();
  const list = useAsync(() => api.business.timeOff(), []);
  const today = todayKey();
  const [masterId, setMasterId] = useState(masters[0]?.id ?? '');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [allDay, setAllDay] = useState(true);
  const [start, setStart] = useState('13:00');
  const [end, setEnd] = useState('15:00');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const add = async () => {
    setErr(null);
    const startsAt = allDay ? toIso(from, 0) : toIso(from, hhmmToMin(start));
    const endsAt = allDay ? toIso(addDays(to < from ? from : to, 1), 0) : toIso(from, hhmmToMin(end));
    setBusy(true);
    try {
      await api.business.addTimeOff({ master_id: masterId, starts_at: startsAt, ends_at: endsAt, reason: reason.trim() });
      toast.show(t('dash.off.added'), 'success');
      setReason('');
      list.reload();
    } catch (e) {
      setErr(toApiError(e).detail);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await api.business.removeTimeOff(id);
      list.setData((d) => d?.filter((x) => x.id !== id) ?? d);
      toast.show(t('dash.off.removed'), 'success');
    } catch (e) {
      toast.show(toApiError(e).detail, 'error');
    }
  };

  const span = (a: string, b: string) => {
    const x = parseIso(a);
    const y = parseIso(b);
    if (x.minutes === 0 && y.minutes === 0) {
      const last = addDays(y.date, -1);
      return last === x.date ? formatDayLabel(x.date, t) : `${formatDayLabel(x.date, t)} — ${formatDayLabel(last, t)}`;
    }
    return `${formatDayLabel(x.date, t)}, ${minToHHMM(x.minutes)}–${minToHHMM(y.minutes)}`;
  };

  return (
    <Card variant="white" style={{ marginTop: 18 }}>
      <h2 style={{ fontSize: 20 }}>{t('dash.off.title')}</h2>
      <p className="muted" style={{ fontSize: 14, margin: '4px 0 14px' }}>{t('dash.off.text')}</p>
      <div className={s.offForm}>
        {masters.length > 1 && (
          <Select label={t('dash.master')} value={masterId} onChange={(e) => setMasterId(e.target.value)}>
            {masters.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        )}
        <Input type="date" label={allDay ? t('dash.off.from') : t('dash.off.day')} value={from} min={today} onChange={(e) => setFrom(e.target.value)} />
        {allDay ? (
          <Input type="date" label={t('dash.off.to')} value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        ) : (
          <div className={s.times}>
            <Select label={t('dash.sch.start')} value={start} onChange={(e) => setStart(e.target.value)}>{TIMES.map((x) => <option key={x}>{x}</option>)}</Select>
            <Select label={t('dash.sch.end')} value={end} onChange={(e) => setEnd(e.target.value)}>{TIMES.map((x) => <option key={x}>{x}</option>)}</Select>
          </div>
        )}
        <Input label={t('dash.off.reason')} value={reason} onChange={(e) => setReason(e.target.value.slice(0, 120))} placeholder={t('dash.off.reasonPh')} />
      </div>
      <div className={s.offActions}>
        <Switch checked={allDay} onChange={setAllDay} label={<span>{t('dash.off.allDay')}</span>} />
        <Button variant="dark" onClick={add} loading={busy} disabled={!masterId}>{t('dash.off.add')}</Button>
      </div>
      {err && <div style={{ marginTop: 10 }}><InlineError>{err}</InlineError></div>}
      {list.error ? <ErrorState message={list.error.detail} onRetry={list.reload} /> : list.data && list.data.length > 0 && (
        <ul className={s.offList}>
          {list.data.map((x) => (
            <li key={x.id}>
              <span><b>{span(x.starts_at, x.ends_at)}</b>{masters.length > 1 && ` · ${masters.find((m) => m.id === x.master_id)?.name ?? ''}`}{x.reason && <small> — {x.reason}</small>}</span>
              <Button size="sm" variant="ghost" onClick={() => remove(x.id)} leading={<Icon name="trash" size={15} />}>{t('dash.off.open')}</Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function MasterSchedule({ master }: { master: Master }) {
  const { t } = useT();
  const toast = useToast();
  const { reload, kind } = useDash();
  const [auto, setAuto] = useState(master.auto_confirm ?? true);
  const toggleAuto = async (v: boolean) => {
    setAuto(v);
    try {
      await api.business.setAutoConfirm(master.id, v);
      toast.show(v ? t('dash.sch.autoOn') : t('dash.sch.autoOff'), 'success');
    } catch (e) {
      setAuto(!v);
      toast.show(toApiError(e).detail, 'error');
    }
  };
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
      {api.auth.required && (
        <div className={s.schExtra}>
          <Switch checked={auto} onChange={toggleAuto} label={<span>{t('dash.sch.autoConfirm')}</span>} />
          <small className="muted">{auto ? t('dash.sch.autoOn') : t('dash.sch.autoOff')}</small>
          {kind === 'salon' && <StaffAccess master={master} />}
        </div>
      )}
    </Card>
  );
}

/** Владелец салона даёт мастеру вход в его кабинет: по этому номеру мастер видит свои записи и расписание */
function StaffAccess({ master }: { master: Master }) {
  const { t } = useT();
  const toast = useToast();
  const [phone, setPhone] = useState(master.phone ? formatPhoneInput(master.phone) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null);
    if (phone && validateKzPhone(phone)) return setErr(t('auth.badPhone'));
    setBusy(true);
    try {
      const r = await api.business.setMasterPhone(master.id, phone ? phone : null);
      toast.show(r.phone ? (r.has_account ? t('dash.access.linked') : t('dash.access.saved')) : t('dash.access.removed'), 'success');
    } catch (e) {
      setErr(toApiError(e).detail);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={s.access}>
      <PhoneInput label={t('dash.access.label')} value={phone} onChange={setPhone} hint={t('dash.access.hint')} />
      {err && <InlineError>{err}</InlineError>}
      <Button size="sm" variant="secondary" onClick={save} loading={busy}>{t('dash.access.save')}</Button>
    </div>
  );
}
