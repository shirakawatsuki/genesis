import type { WeeklyHours } from '@/types';
import { useT, type TKey } from '@/i18n';
import { todayKey, weekdayOf } from '@/lib/dates';
import s from './detail.module.css';

export function WorkingHours({ hours }: { hours: WeeklyHours }) {
  const { t } = useT();
  const wd = weekdayOf(todayKey());
  return (
    <table className={s.hours}>
      <caption className="sr-only">{t('salon.hours')}</caption>
      <tbody>
        {(['1', '2', '3', '4', '5', '6', '7'] as const).map((d) => {
          const h = hours[d];
          return (
            <tr key={d} className={Number(d) === wd ? s.today : undefined}>
              <td>{t(`weekday.short.${d}` as TKey)}</td>
              <td>{h ? `${h.start} — ${h.end}` : t('salon.closed')}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
