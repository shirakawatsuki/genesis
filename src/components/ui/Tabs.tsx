import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import s from './Tabs.module.css';
import { cx } from '@/lib/cx';

export interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
  badge?: number;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (v: T) => void;
  variant?: 'pill' | 'underline';
  idPrefix?: string;
  /** есть связанный <TabPanel> — тогда проставляем aria-controls */
  withPanels?: boolean;
  className?: string;
  'aria-label'?: string;
}

/** Табы с клавиатурной навигацией (← →, Home, End) по паттерну WAI-ARIA */
export function Tabs<T extends string>({ items, value, onChange, variant = 'pill', idPrefix = 'tab', withPanels = false, className, ...aria }: TabsProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % items.length;
    if (e.key === 'ArrowLeft') next = (i - 1 + items.length) % items.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      onChange(items[next].value);
      refs.current[next]?.focus();
    }
  };
  return (
    <div role="tablist" className={cx(s.list, variant === 'underline' && s.underline, className)} {...aria}>
      {items.map((it, i) => (
        <button
          key={it.value}
          ref={(el) => (refs.current[i] = el)}
          role="tab"
          type="button"
          id={`${idPrefix}-${it.value}`}
          aria-selected={it.value === value}
          aria-controls={withPanels ? `${idPrefix}-panel-${it.value}` : undefined}
          tabIndex={it.value === value ? 0 : -1}
          className={s.tab}
          onClick={() => onChange(it.value)}
          onKeyDown={(e) => onKey(e, i)}
        >
          {it.label}
          {it.badge !== undefined && it.badge > 0 && <span className={s.badge}>{it.badge}</span>}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ idPrefix = 'tab', value, children, className }: { idPrefix?: string; value: string; children: ReactNode; className?: string }) {
  return (
    <div role="tabpanel" id={`${idPrefix}-panel-${value}`} aria-labelledby={`${idPrefix}-${value}`} className={className} tabIndex={0}>
      {children}
    </div>
  );
}
