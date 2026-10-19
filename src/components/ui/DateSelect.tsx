import { useMemo, useState } from 'react';
import { useT, type TKey } from '@/i18n';
import { addDays, dayOfMonth, monthOf, todayKey, weekdayOf } from '@/lib/dates';
import { formatDayLabel } from '@/lib/format';
import { cx } from '@/lib/cx';
import type { ISODate } from '@/types';
import { Dropdown } from './Dropdown';
import { Icon } from './Icon';
import s from './Dropdown.module.css';

/** Значение: '' — любая дата, YYYY-MM-DD — конкретный день, 'weekend' — ближайшие выходные */
export type DateFilterValue = string;
const PICK = '__pick';
const RANGE_DAYS = 60;

interface Props {
  id?: string;
  label: string;
  value: DateFilterValue;
  onChange: (v: DateFilterValue) => void;
  onDark?: boolean;
}

/** «Когда»: Любая дата · Сегодня · Завтра · На выходных · Выбрать дату (календарь в том же меню/шторке) */
export function DateSelect({ id, label, value, onChange, onDark }: Props) {
  const { t } = useT();
  const today = todayKey();
  const tomorrow = addDays(today, 1);
  const [calendar, setCalendar] = useState(false);
  const custom = !!value && value !== today && value !== tomorrow && value !== 'weekend';
  const options = [
    { value: '', label: t('home.search.anyDate') },
    { value: today, label: t('common.today') },
    { value: tomorrow, label: t('common.tomorrow') },
    { value: 'weekend', label: t('date.weekend') },
    { value: PICK, label: t('date.pick') },
  ];
  return (
    <Dropdown
      id={id}
      label={label}
      value={custom ? PICK : value}
      display={custom ? formatDayLabel(value, t) : undefined}
      options={options}
      onDark={onDark}
      onOpen={() => setCalendar(false)}
      onChange={(v) => (v === PICK ? setCalendar(true) : onChange(v))}
      panel={calendar ? (close) => <Calendar value={custom ? value : null} onPick={(d) => { onChange(d); close(); }} onBack={() => setCalendar(false)} /> : null}
    />
  );
}

function Calendar({ value, onPick, onBack }: { value: ISODate | null; onPick: (d: ISODate) => void; onBack: () => void }) {
  const { t } = useT();
  const today = todayKey();
  const last = addDays(today, RANGE_DAYS);
  const [month, setMonth] = useState((value ?? today).slice(0, 7)); // YYYY-MM
  const cells = useMemo(() => {
    const first = `${month}-01`;
    const lead = weekdayOf(first) - 1; // понедельник — первый
    const out: Array<ISODate | null> = Array.from({ length: lead }, () => null);
    for (let d = first; d.startsWith(month); d = addDays(d, 1)) out.push(d);
    return out;
  }, [month]);
  const shift = (n: number) => {
    const [y, m] = month.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
  };
  const title = `${t(`month.nom.${monthOf(`${month}-01`)}` as TKey)} ${month.slice(0, 4)}`;
  return (
    <div className={s.cal}>
      <div className={s.calHead}>
        <button type="button" className={s.calNav} onClick={() => shift(-1)} disabled={month <= today.slice(0, 7)} aria-label={t('date.prevMonth')}><Icon name="chevronLeft" size={18} /></button>
        <b aria-live="polite">{title}</b>
        <button type="button" className={s.calNav} onClick={() => shift(1)} disabled={month >= last.slice(0, 7)} aria-label={t('date.nextMonth')}><Icon name="chevronRight" size={18} /></button>
      </div>
      <div className={s.calGrid} role="group" aria-label={title}>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => <span key={d} className={s.calWd} aria-hidden="true">{t(`weekday.short.${d}` as TKey)}</span>)}
        {cells.map((d, i) =>
          d ? (
            <button key={d} type="button" className={cx(s.calDay, d === today && s.today)} disabled={d < today || d > last} aria-pressed={d === value} aria-label={formatDayLabel(d, t)} onClick={() => onPick(d)}>
              {dayOfMonth(d)}
            </button>
          ) : (
            <span key={`e${i}`} />
          ),
        )}
      </div>
      <button type="button" className={s.calBack} onClick={onBack}>{t('date.backToList')}</button>
    </div>
  );
}
