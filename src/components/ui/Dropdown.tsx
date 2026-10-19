import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n';
import { useBackClose } from '@/hooks/useAppHistory';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { cx } from '@/lib/cx';
import { Icon } from './Icon';
import s from './Dropdown.module.css';

export interface DropdownOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface Props {
  id?: string;
  /** подпись поля — для aria и заголовка шторки */
  label: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  onDark?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  /** текст на кнопке вместо подписи выбранного пункта (напр. выбранная в календаре дата) */
  display?: string;
  /** доп. панель вместо списка (календарь «Выбрать дату»); null — обычный список */
  panel?: ((close: () => void) => ReactNode) | null;
  /** вызывается при каждом открытии (сбросить панель к списку) */
  onOpen?: () => void;
  className?: string;
  /** своя кнопка (шапка): класс вместо стандартного поля и её содержимое */
  triggerClass?: string;
  triggerContent?: ReactNode;
  /** aria-label кнопки, если у неё нет видимой подписи */
  ariaLabel?: string;
}

/** Блокировка прокрутки страницы под шторкой */
function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const html = document.documentElement;
    const prev = [html.style.overflow, document.body.style.overflow];
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prev[0];
      document.body.style.overflow = prev[1];
    };
  }, [active]);
}

/**
 * Выпадающий список в стиле сайта вместо системного <select>.
 * Компьютер — тёмное стеклянное меню под полем; телефон — шторка снизу (ручка, свайп вниз, «назад», фон).
 * Клавиатура: ↑/↓, Home/End, Enter/Space — выбрать, Esc — закрыть, буквы — переход к пункту.
 */
export function Dropdown({ id: idProp, label, value, options, onChange, onDark, disabled, invalid, describedBy, display, panel, onOpen, className, triggerClass, triggerContent, ariaLabel }: Props) {
  const { t } = useT();
  const auto = useId();
  const id = idProp ?? auto;
  const listId = `${id}-list`;
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const selectedIdx = Math.max(0, options.findIndex((o) => o.value === value));
  const current = options.find((o) => o.value === value);

  const close = useCallback((focus = true) => {
    setOpen(false);
    if (focus) btn.current?.focus();
  }, []);
  useBackClose(open, () => close(false));
  useScrollLock(open && isMobile);

  const openList = () => {
    if (disabled) return;
    setActive(selectedIdx);
    onOpen?.();
    setOpen(true);
  };

  // позиция меню (портал, position: fixed) — пересчитывается при прокрутке и ресайзе
  useLayoutEffect(() => {
    if (!open || isMobile) return;
    const place = () => {
      const r = btn.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom;
      const up = below < 280 && r.top > below;
      setPos({ left: Math.min(r.left, window.innerWidth - Math.max(r.width, 220) - 8), top: up ? r.top - 6 : r.bottom + 6, width: Math.max(r.width, 220), up });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, isMobile]);

  // фокус в список — после того как меню смонтировано (на компьютере ждём расчёта позиции)
  useEffect(() => {
    if (open && !panel) list.current?.focus({ preventScroll: true });
  }, [open, panel, pos]);

  // клик вне меню (компьютер)
  useEffect(() => {
    if (!open || isMobile) return;
    const onDown = (e: MouseEvent) => {
      const tgt = e.target as Node;
      if (btn.current?.contains(tgt) || menuRef.current?.contains(tgt)) return;
      close(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, isMobile, close]);

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const pick = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    onChange(o.value);
    // «Выбрать дату» оставляет меню открытым — дальше календарь
    if (!panelOpensFor(o.value)) close();
  };
  const panelOpensFor = (v: string) => v === '__pick';

  const move = (from: number, dir: 1 | -1) => {
    let i = from;
    for (let k = 0; k < options.length; k++) {
      i = (i + dir + options.length) % options.length;
      if (!options[i].disabled) return i;
    }
    return from;
  };

  const onListKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => move(a, 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => move(a, -1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(move(-1, 1)); }
    else if (e.key === 'End') { e.preventDefault(); setActive(move(options.length, -1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close(false);
    else if (e.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + e.key.toLowerCase(), at: now };
      const i = options.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) setActive(i);
    }
  };

  const onBtnKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openList();
    }
  };

  // свайп шторки вниз
  const drag = useRef<{ y: number; dy: number } | null>(null);
  const onDragStart = (e: RPointerEvent) => {
    drag.current = { y: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onDragMove = (e: RPointerEvent) => {
    if (!drag.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y);
    if (sheetRef.current) sheetRef.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onDragEnd = () => {
    const dy = drag.current?.dy ?? 0;
    drag.current = null;
    if (sheetRef.current) sheetRef.current.style.transform = '';
    if (dy > 80) close(false);
  };

  const listbox = (
    <ul
      ref={list}
      id={listId}
      role="listbox"
      tabIndex={-1}
      aria-label={label}
      aria-activedescendant={open ? `${id}-o${active}` : undefined}
      className={s.list}
      onKeyDown={onListKey}
    >
      {options.map((o, i) => (
        <li
          key={o.value + i}
          id={`${id}-o${i}`}
          data-i={i}
          role="option"
          aria-selected={o.value === value}
          aria-disabled={o.disabled || undefined}
          className={cx(s.option, i === active && s.active, o.disabled && s.disabledOpt)}
          onMouseEnter={() => !o.disabled && setActive(i)}
          onClick={() => pick(i)}
        >
          <span>{o.label}</span>
          {o.value === value && <Icon name="check" size={16} />}
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <button
        ref={btn}
        id={id}
        type="button"
        className={triggerClass ?? cx(s.trigger, onDark && s.onDark, className)}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={onBtnKey}
      >
        {triggerContent ?? (
          <>
            <span className={s.value}>{display ?? current?.label ?? ''}</span>
            <Icon name="chevronDown" size={16} />
          </>
        )}
      </button>
      {open &&
        createPortal(
          isMobile ? (
            <div className={s.backdrop} onClick={(e) => e.target === e.currentTarget && close(false)} onKeyDown={(e) => e.key === 'Escape' && close()} data-dd>
              <div ref={sheetRef} className={s.sheet} role="dialog" aria-modal="true" aria-label={label}>
                <div className={s.sheetHead} onPointerDown={onDragStart} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}>
                  <span className={s.grip} aria-hidden="true" />
                  <b>{label}</b>
                  <button type="button" className={s.close} onClick={() => close(false)} onPointerDown={(e) => e.stopPropagation()} aria-label={t('common.close')}>
                    <Icon name="x" size={18} />
                  </button>
                </div>
                <div className={s.sheetBody}>{panel ? panel(() => close()) : listbox}</div>
              </div>
            </div>
          ) : (
            pos && (
              <div
                ref={menuRef}
                data-dd
                onKeyDown={(e) => e.key === 'Escape' && close()}
                className={cx(s.menu, pos.up && s.up)}
                style={{ left: pos.left, top: pos.up ? undefined : pos.top, bottom: pos.up ? window.innerHeight - pos.top : undefined, width: pos.width }}
              >
                {panel ? panel(() => close()) : listbox}
              </div>
            )
          ),
          document.body,
        )}
    </>
  );
}
