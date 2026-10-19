import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import type React from 'react';
import { useT } from '@/i18n';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { cx } from '@/lib/cx';
import { Icon } from './Icon';
import s from './Rail.module.css';

/**
 * Горизонтальная лента карточек.
 * Компьютер: своя полоса прокрутки (трек 8px, ползунок с градиентом, перетаскивание, клик по треку) и стрелки ‹ ›.
 * Телефон: свайп, точки-индикаторы, следующая карточка выглядывает справа.
 * Карточки останавливаются по краю (scroll-snap), все одной высоты.
 */
export interface RailState {
  ref: React.RefObject<HTMLUListElement>;
  /** callback-ref для <ul>: лента может появиться позже (после загрузки данных) */
  attach: (el: HTMLUListElement | null) => void;
  canPrev: boolean;
  canNext: boolean;
  step: (dir: 1 | -1) => void;
  progress: { left: number; width: number; scroll: number; max: number; index: number; count: number };
  sync: () => void;
}

export function useRail(): RailState {
  const ref = useRef<HTMLUListElement>(null) as React.MutableRefObject<HTMLUListElement | null>;
  const [node, setNode] = useState<HTMLUListElement | null>(null);
  const attach = useCallback((el: HTMLUListElement | null) => {
    ref.current = el;
    setNode(el);
  }, []);
  const [st, setSt] = useState({ canPrev: false, canNext: false, progress: { left: 0, width: 1, scroll: 0, max: 0, index: 0, count: 0 } });
  const sync = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const first = el.firstElementChild as HTMLElement | null;
    const stepW = first ? first.offsetWidth + parseFloat(getComputedStyle(el).columnGap || '0') : el.clientWidth;
    const count = el.children.length;
    const index = Math.min(count - 1, Math.round(el.scrollLeft / Math.max(1, stepW)));
    setSt({
      canPrev: el.scrollLeft > 2,
      canNext: el.scrollLeft < max - 2,
      progress: { left: max ? el.scrollLeft / max : 0, width: el.scrollWidth ? el.clientWidth / el.scrollWidth : 1, scroll: el.scrollLeft, max, index: el.scrollLeft >= max - 2 && max > 0 ? count - 1 : index, count },
    });
  }, []);
  useEffect(() => {
    const el = node;
    if (!el) return;
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    const mo = new MutationObserver(sync);
    mo.observe(el, { childList: true });
    return () => {
      el.removeEventListener('scroll', sync);
      ro.disconnect();
      mo.disconnect();
    };
  }, [sync, node]);
  const step = useCallback((dir: 1 | -1) => {
    const el = ref.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (!el || !first) return;
    const w = first.offsetWidth + parseFloat(getComputedStyle(el).columnGap || '0');
    el.scrollBy({ left: dir * w, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, []);
  return { ref: ref as React.RefObject<HTMLUListElement>, attach, ...st, step, sync };
}

/** Круглые стрелки ‹ › рядом с «Смотреть все» (только компьютер) */
export function RailArrows({ rail, label }: { rail: RailState; label?: string }) {
  const { t } = useT();
  if (rail.progress.max <= 0) return null;
  return (
    <div className={s.arrows} role="group" aria-label={label}>
      <button type="button" className={s.arrow} onClick={() => rail.step(-1)} disabled={!rail.canPrev} aria-label={t('rail.prev')}>
        <Icon name="chevronLeft" size={20} />
      </button>
      <button type="button" className={s.arrow} onClick={() => rail.step(1)} disabled={!rail.canNext} aria-label={t('rail.next')}>
        <Icon name="chevronRight" size={20} />
      </button>
    </div>
  );
}

export function Rail({ rail, label, children, className, itemClass, busy }: { rail: RailState; label: string; children: ReactNode; className?: string; itemClass?: string; busy?: boolean }) {
  const isMobile = useIsMobile();
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; scroll: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const { left, width, max, index, count } = rail.progress;

  // ползунок: ширина пропорциональна видимой части, минимум 80px
  const trackW = trackRef.current?.clientWidth ?? 0;
  const thumbW = Math.max(80, trackW * width);
  const thumbX = (trackW - thumbW) * left;

  const onThumbDown = (e: RPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    drag.current = { x: e.clientX, scroll: rail.ref.current?.scrollLeft ?? 0 };
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onThumbMove = (e: RPointerEvent) => {
    const el = rail.ref.current;
    if (!drag.current || !el || trackW <= thumbW) return;
    const k = max / (trackW - thumbW);
    el.scrollLeft = drag.current.scroll + (e.clientX - drag.current.x) * k;
  };
  const onThumbUp = () => {
    drag.current = null;
    setDragging(false);
  };
  // клик по треку — перемотка к этому месту
  const onTrackDown = (e: RPointerEvent) => {
    const el = rail.ref.current;
    const r = trackRef.current?.getBoundingClientRect();
    if (!el || !r) return;
    const x = Math.min(Math.max(0, e.clientX - r.left - thumbW / 2), r.width - thumbW);
    el.scrollTo({ left: (x / Math.max(1, r.width - thumbW)) * max, behavior: 'smooth' });
  };

  return (
    <div className={cx(s.wrap, className)}>
      <ul ref={rail.attach} className={cx(s.track, itemClass)} aria-label={label} aria-busy={busy} tabIndex={0}>
        {children}
      </ul>
      {max > 0 && !isMobile && (
        <div ref={trackRef} className={cx(s.bar, dragging && s.dragging)} onPointerDown={onTrackDown} aria-hidden="true">
          <div className={s.thumb} style={{ width: thumbW, transform: `translateX(${thumbX}px)` }} onPointerDown={onThumbDown} onPointerMove={onThumbMove} onPointerUp={onThumbUp} onPointerCancel={onThumbUp} />
        </div>
      )}
      {max > 0 && isMobile && count > 1 && (
        <div className={s.dots} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => <span key={i} className={cx(s.dot, i === index && s.dotOn)} />)}
        </div>
      )}
    </div>
  );
}
