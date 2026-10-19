import { useEffect, useId, useRef, type ReactNode } from 'react';
import type React from 'react';
import { createPortal } from 'react-dom';
import s from './Modal.module.css';
import { cx } from '@/lib/cx';
import { Icon } from './Icon';
import { useT } from '@/i18n';
import { useBackClose } from '@/hooks/useAppHistory';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** на мобильных — выезжает снизу как шторка */
  sheet?: boolean;
  /** боковая панель справа на всю высоту (мобильное меню) */
  drawer?: boolean;
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, title, children, footer, wide, sheet = true, drawer }: ModalProps) {
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // жест «назад» закрывает окно, а не уходит со страницы
  useBackClose(open, () => onCloseRef.current());

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const node = ref.current;
    const first = node?.querySelector<HTMLElement>('[data-autofocus]') ?? node?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === 'Tab' && node) {
        const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (!items.length) return;
        const a = items[0];
        const b = items[items.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          b.focus();
        } else if (!e.shiftKey && document.activeElement === b) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [open]);

  // свайп шторки вниз за шапку — закрыть
  const drag = useRef<{ y: number; dy: number } | null>(null);
  const onDragStart = (e: React.PointerEvent) => {
    if (!sheet || drawer || (e.target as HTMLElement).closest('button')) return;
    drag.current = { y: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onDragMove = (e: React.PointerEvent) => {
    if (!drag.current || !ref.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y);
    ref.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onDragEnd = () => {
    if (!drag.current) return;
    const dy = drag.current.dy;
    drag.current = null;
    if (ref.current) ref.current.style.transform = '';
    if (dy > 90) onCloseRef.current();
  };

  // боковое меню: свайп вправо — закрыть
  const hdrag = useRef<{ x: number; y: number; dx: number } | null>(null);
  const onHStart = (e: React.PointerEvent) => {
    if (drawer && e.pointerType !== 'mouse') hdrag.current = { x: e.clientX, y: e.clientY, dx: 0 };
  };
  const onHMove = (e: React.PointerEvent) => {
    const d = hdrag.current;
    if (!d || !ref.current) return;
    if (Math.abs(e.clientY - d.y) > Math.abs(e.clientX - d.x) + 10) { hdrag.current = null; ref.current.style.transform = ''; return; }
    d.dx = Math.max(0, e.clientX - d.x);
    ref.current.style.transform = `translateX(${d.dx}px)`;
  };
  const onHEnd = () => {
    const d = hdrag.current;
    hdrag.current = null;
    if (ref.current) ref.current.style.transform = '';
    if (d && d.dx > 80) onCloseRef.current();
  };

  if (!open) return null;
  return createPortal(
    <div className={cx(s.backdrop, drawer ? s.drawer : sheet && s.sheet)} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={cx(s.modal, wide && s.wide)} role="dialog" aria-modal="true" aria-labelledby={titleId} onPointerDown={onHStart} onPointerMove={onHMove} onPointerUp={onHEnd} onPointerCancel={onHEnd}>
        <div className={s.head} onPointerDown={onDragStart} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className={s.close} onClick={onClose} aria-label={t('common.close')}>
            <Icon name="x" />
          </button>
        </div>
        <div className={s.body}>{children}</div>
        {footer && <div className={s.foot}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
