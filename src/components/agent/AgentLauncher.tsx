import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useT } from '@/i18n';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useBackClose } from '@/hooks/useAppHistory';
import { Icon } from '@/components/ui';
import s from './AgentLauncher.module.css';

const AgentChat = lazy(() => import('./AgentChat'));
export const OPEN_AGENT = 'genesis:agent-open';

/** Плавающая кнопка чата консьержа (клиенты) — правый нижний угол, над нижним меню */
export function AgentLauncher() {
  const { t } = useT();
  const isMobile = useIsMobile();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useBackClose(open, () => setOpen(false));
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(OPEN_AGENT, on);
    return () => window.removeEventListener(OPEN_AGENT, on);
  }, []);
  // на мобильной карте кнопка спрятана (там шторка и «Рядом со мной»); чат открывается из меню
  const hidden = isMobile && /^\/[a-z]+\/map/.test(pathname);
  return (
    <>
      {!open && !hidden && (
        <button type="button" className={s.fab} onClick={() => setOpen(true)} aria-label={t('agent.open')} title={t('agent.title')}>
          <Icon name="sparkles" size={24} />
        </button>
      )}
      {open && (
        <Suspense fallback={null}>
          <AgentChat role="client" variant="floating" onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
