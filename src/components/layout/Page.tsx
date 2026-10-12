import type { ReactNode } from 'react';
import s from './Page.module.css';
import { cx } from '@/lib/cx';

export function Page({ children, sand, className }: { children: ReactNode; sand?: boolean; className?: string }) {
  return <div className={cx(s.page, sand && s.sand, className)}>{children}</div>;
}

export function Section({ children, sand, className, id, dark }: { children: ReactNode; sand?: boolean; className?: string; id?: string; dark?: boolean }) {
  return (
    <section id={id} className={cx(s.section, sand && s.sand, dark && s.onDark, className)}>
      <div className="wrap">{children}</div>
    </section>
  );
}

export function SectionHead({ title, text, eyebrow, center, action, as: H = 'h2' }: { title: ReactNode; text?: ReactNode; eyebrow?: ReactNode; center?: boolean; action?: ReactNode; as?: 'h1' | 'h2' }) {
  const head = (
    <div className={cx(s.head, center && s.center)}>
      {eyebrow && <span className={s.eyebrow}>{eyebrow}</span>}
      <H>{title}</H>
      {text && <p>{text}</p>}
    </div>
  );
  if (!action) return head;
  return (
    <div className={s.row}>
      {head}
      {action}
    </div>
  );
}
