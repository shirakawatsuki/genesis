import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import s from './Toast.module.css';
import { cx } from '@/lib/cx';
import { Icon } from './Icon';
import { useT } from '@/i18n';

type Tone = 'info' | 'success' | 'error';
interface ToastItem {
  id: number;
  text: string;
  tone: Tone;
}
interface ToastApi {
  show: (text: string, tone?: Tone) => void;
}

const Ctx = createContext<ToastApi>({ show: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useT();
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const show = useCallback(
    (text: string, tone: Tone = 'info') => {
      const id = ++seq.current;
      setItems((xs) => [...xs.slice(-2), { id, text, tone }]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss],
  );
  const api = useMemo(() => ({ show }), [show]);
  return (
    <Ctx.Provider value={api}>
      {children}
      <div className={s.region} role="status" aria-live="polite">
        {items.map((it) => (
          <div key={it.id} className={cx(s.toast, s[it.tone])}>
            <Icon name={it.tone === 'error' ? 'alert' : it.tone === 'success' ? 'check' : 'info'} size={18} />
            <span>{it.text}</span>
            <button type="button" className={s.close} onClick={() => dismiss(it.id)} aria-label={t('common.close')}>
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
