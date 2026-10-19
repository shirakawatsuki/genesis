import type { ReactNode } from 'react';
import { Dropdown, Icon } from '@/components/ui';
import s from './CitySwitcher.module.css';

interface Option<T extends string> {
  value: T;
  label: string;
  lang?: string;
}

/** Компактный выпадающий список для шапки (город). Меню и шторка — общий Dropdown сайта. */
export function HeaderDropdown<T extends string>({ value, options, onChange, label, leading, display }: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  label: string;
  leading?: ReactNode;
  display: ReactNode;
  align?: 'left' | 'right';
}) {
  return (
    <div className={s.wrap}>
      <Dropdown
        label={label}
        ariaLabel={label}
        value={value}
        options={options}
        onChange={(v) => onChange(v as T)}
        triggerClass={s.btn}
        triggerContent={
          <>
            {leading}
            <span className={s.short}>{display}</span>
            <Icon name="chevronDown" size={14} />
          </>
        }
      />
    </div>
  );
}
