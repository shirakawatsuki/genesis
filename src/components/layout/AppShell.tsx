import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';
import { BottomNav } from './BottomNav';
import { Footer } from './Footer';

/** Корневой layout: шапка, контент, футер, нижняя навигация на мобилке. */
export function AppShell() {
  const { pathname, hash } = useLocation();
  const fullscreen = pathname.startsWith('/map');

  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <>
      <Header />
      <main id="main" tabIndex={-1} style={{ outline: 'none' }}>
        <Outlet />
      </main>
      {!fullscreen && <Footer />}
      <BottomNav />
    </>
  );
}
