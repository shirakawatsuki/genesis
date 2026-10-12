import { useId, useState, type ReactNode } from 'react';
import s from './Accordion.module.css';
import { Icon } from './Icon';

export function Accordion({ items }: { items: Array<{ q: ReactNode; a: ReactNode }> }) {
  const [open, setOpen] = useState<number | null>(0);
  const base = useId();
  return (
    <div className={s.list}>
      {items.map((it, i) => {
        const isOpen = open === i;
        return (
          <div key={i} className={s.item} data-open={isOpen}>
            <h3>
              <button type="button" className={s.q} aria-expanded={isOpen} aria-controls={`${base}-${i}`} id={`${base}-q-${i}`} onClick={() => setOpen(isOpen ? null : i)}>
                <span>{it.q}</span>
                <Icon name="plus" size={20} className={s.plus} />
              </button>
            </h3>
            <div id={`${base}-${i}`} role="region" aria-labelledby={`${base}-q-${i}`} className={s.a} hidden={!isOpen}>
              <p>{it.a}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
