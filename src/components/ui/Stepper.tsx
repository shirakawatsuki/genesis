import s from './Stepper.module.css';
import { cx } from '@/lib/cx';

export function Stepper({ steps, current, label }: { steps: string[]; current: number; label: string }) {
  return (
    <ol className={s.steps} aria-label={label}>
      {steps.map((st, i) => (
        <li key={st} className={cx(s.step, i < current && s.done, i === current && s.active)} aria-current={i === current ? 'step' : undefined}>
          <span className={s.bar} />
          <span className={s.label}>
            {i + 1}. {st}
          </span>
        </li>
      ))}
    </ol>
  );
}
