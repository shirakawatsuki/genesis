import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useT, type TKey } from '@/i18n';

/** Заголовок вкладки и мета-описание: зависят от страницы, выбранного города и языка */
const Ctx = createContext<(name: string | null) => void>(() => {});
/** Название текущего экрана для мобильной шапки («‹ Claw Couture») */
const ScreenCtx = createContext<string | null>(null);
export const useScreenEntity = () => useContext(ScreenCtx);

const SECTION_TITLES: Record<string, TKey> = {
  catalog: 'nav.catalog',
  map: 'nav.map',
  book: 'booking.title',
  'photo-search': 'photo.title',
  me: 'nav.bookings',
  business: 'nav.business',
  dashboard: 'nav.dashboard',
  ui: 'footer.uikit',
};

export function DocumentMetaProvider({ children }: { children: ReactNode }) {
  const [entity, setEntity] = useState<string | null>(null);
  const { t, lang } = useT();
  const { pathname } = useLocation();

  useEffect(() => {
    const parts = pathname.split('/').filter(Boolean);
    const isCity = parts[0] === 'almaty' || parts[0] === 'astana';
    const section = isCity ? parts[1] : parts[0];
    let title: string;
    if ((section === 'salon' || section === 'master') && entity) title = t('meta.title.page', { page: entity });
    else if (section && SECTION_TITLES[section]) title = t('meta.title.page', { page: `${t(SECTION_TITLES[section])}${isCity ? ' · ' + t('city.' + parts[0] as TKey) : ''}` });
    else title = t('meta.title.home');
    document.title = title;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'description';
      document.head.appendChild(meta);
    }
    meta.content = t('meta.description');
  }, [pathname, entity, t, lang]);

  return (
    <Ctx.Provider value={setEntity}>
      <ScreenCtx.Provider value={entity}>{children}</ScreenCtx.Provider>
    </Ctx.Provider>
  );
}

/** Страница салона/мастера сообщает своё название для <title> */
export function useEntityTitle(name: string | undefined) {
  const set = useContext(Ctx);
  useEffect(() => {
    set(name ?? null);
    return () => set(null);
  }, [name, set]);
}
