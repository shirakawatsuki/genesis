import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';
import { BottomNav } from './BottomNav';
import { Footer } from './Footer';
import { DocumentMetaProvider } from '@/hooks/useDocumentMeta';
import { HistoryBridge } from '@/hooks/useAppHistory';
import { useNavMode } from '@/hooks/useViewMode';
import { AgentLauncher } from '@/components/agent/AgentLauncher';

/** Корневой layout: шапка, контент, футер, нижняя навигация на мобилке. */
export function AppShell() {
  const { pathname, hash } = useLocation();
  const fullscreen = /^\/[a-z]+\/map/.test(pathname);
  const mode = useNavMode(pathname);

  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    // страницы грузятся лениво — ждём появления якоря до ~1.5 с
    let tries = 0;
    let timer = 0;
    const find = () => {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (el) el.scrollIntoView({ block: 'start' });
      else if (tries++ < 30) timer = window.setTimeout(find, 50);
    };
    find();
    return () => window.clearTimeout(timer);
  }, [pathname, hash]);

  return (
    <DocumentMetaProvider>
      <HistoryBridge />
      {/* карта: отдельный экран на всю высоту — шапка → карта со шторкой → нижнее меню (в потоке, не поверх) */}
      <div className={fullscreen ? 'app-fullscreen' : undefined}>
        <Header />
        <main id="main" tabIndex={-1} style={{ outline: 'none' }}>
          <Outlet />
        </main>
        {fullscreen && <BottomNav inline />}
      </div>
      {!fullscreen && <Footer />}
      {!fullscreen && <BottomNav />}
      {mode === 'client' && !pathname.startsWith('/dashboard') && <AgentLauncher />}
    </DocumentMetaProvider>
  );
}
