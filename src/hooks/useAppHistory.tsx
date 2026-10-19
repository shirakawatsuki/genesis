import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

/**
 * История переходов внутри сайта и системный жест «назад».
 *
 * - depth — сколько шагов назад можно сделать внутри сайта (если 0, кнопка «Назад» ведёт на главную).
 * - Обработчики «назад» (шторки, меню, модальные окна, шаги записи) — стек: верхний срабатывает первым.
 *   Открытое окно кладёт запись в history (pushState), поэтому жест «назад» закрывает окно, а не уходит со страницы.
 * - В артефакте сайт работает на MemoryRouter: адрес iframe не меняется. Тогда каждый переход дублируется
 *   записью в window.history (мост), и жест «назад» переводит MemoryRouter на шаг назад.
 */
/** can — готов ли обработчик сработать сейчас; run — закрыть окно / шаг назад */
type BackHandler = { can: () => boolean; run: () => void };

let depth = 0;
const handlers: BackHandler[] = [];
/** сколько наших записей (окна, шаги) лежит в window.history сверху */
let pending = 0;
const MEMORY = import.meta.env?.VITE_ROUTER === 'memory';
let bridgeOk = MEMORY;

function pushEntry() {
  try {
    // сохраняем state роутера (key/idx), чтобы BrowserRouter не считал это новой страницей
    window.history.pushState({ ...(window.history.state ?? {}), gx: Date.now() }, '');
    pending++;
    return true;
  } catch {
    bridgeOk = false;
    return false;
  }
}

/** Отдать «назад» верхнему обработчику. true — обработано (закрыли окно, шаг назад в записи). */
function topHandler(): BackHandler | null {
  for (let i = handlers.length - 1; i >= 0; i--) if (handlers[i].can()) return handlers[i];
  return null;
}
function runHandlers(): boolean {
  const h = topHandler();
  if (!h) return false;
  h.run();
  return true;
}

/** Ставится один раз внутри роутера (AppShell) */
export function HistoryBridge() {
  const loc = useLocation();
  const type = useNavigationType();
  const navigate = useNavigate();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (type === 'PUSH') {
      depth++;
      if (MEMORY && bridgeOk) pushEntry();
    } else if (type === 'POP') depth = Math.max(0, depth - 1);
  }, [loc.key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onPop = () => {
      if (pending > 0) pending--;
      if (runHandlers()) return;
      if (MEMORY && depth > 0) navigate(-1);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [navigate]);
  return null;
}

/**
 * Пока active — жест/кнопка «назад» вызывает onBack (закрыть шторку, меню, окно).
 * При открытии добавляется запись истории.
 */
export function useBackClose(active: boolean, onBack: () => void) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    if (!active) return;
    pushEntry();
    let done = false;
    const h: BackHandler = {
      can: () => !done,
      run: () => {
        done = true;
        ref.current();
      },
    };
    handlers.push(h);
    return () => {
      done = true;
      const i = handlers.lastIndexOf(h);
      if (i >= 0) handlers.splice(i, 1);
    };
  }, [active]);
}

/** Шаги внутри страницы (мастер записи): «назад» возвращает на предыдущий шаг, ничего не сбрасывая */
export function useBackSteps(step: number, back: () => void) {
  const ref = useRef({ step, back });
  ref.current = { step, back };
  const prev = useRef(step);
  useEffect(() => {
    if (step > prev.current) pushEntry();
    prev.current = step;
  }, [step]);
  useEffect(() => {
    const h: BackHandler = { can: () => ref.current.step > 0, run: () => ref.current.back() };
    handlers.push(h);
    return () => {
      const i = handlers.lastIndexOf(h);
      if (i >= 0) handlers.splice(i, 1);
    };
  }, []);
}

/** Кнопка «Назад» в шапке: окно/шаг → предыдущая страница сайта → главная */
export function useGoBack(home: string) {
  const navigate = useNavigate();
  return useCallback(() => {
    if (topHandler()) {
      // запись окна/шага в истории снимаем через history.back() — тогда следующий жест «назад» не «съедается»
      if (pending > 0) window.history.back();
      else runHandlers();
      return;
    }
    if (depth > 0) {
      if (MEMORY && bridgeOk) window.history.back();
      else navigate(-1);
    } else navigate(home, { replace: true });
  }, [navigate, home]);
}
