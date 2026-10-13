import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui';
import s from './CitySwitcher.module.css';

interface Option<T extends string> {
  value: T;
  label: string;
  lang?: string;
}

/** Компактный выпадающий список для шапки (город, язык на мобилке) */
export function HeaderDropdown<T extends string>({ value, options, onChange, label, leading, display, align = 'left' }: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  label: string;
  leading?: ReactNode;
  display: ReactNode;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={s.wrap} ref={ref}>
      <button type="button" className={s.btn} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)} aria-label={label}>
        {leading}
        <span className={s.short}>{display}</span>
        <Icon name="chevronDown" size={14} />
      </button>
      {open && (
        <ul className={`${s.menu} ${align === 'right' ? s.right : ''}`} role="listbox" aria-label={label}>
          {options.map((o) => (
            <li key={o.value}>
              <button type="button" role="option" aria-selected={o.value === value} lang={o.lang} onClick={() => { setOpen(false); onChange(o.value); }}>
                {o.label}
                {o.value === value && <Icon name="check" size={16} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
