import { useEffect, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import s from './Header.module.css';
import { useT } from '@/i18n';
import { useNavMode, useViewMode } from '@/hooks/useViewMode';
import { useCityPath } from '@/hooks/useCity';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { CitySwitcher } from './CitySwitcher';
import { MobileMenu } from './MobileMenu';
import { useGoBack } from '@/hooks/useAppHistory';
import { useScreenEntity } from '@/hooks/useDocumentMeta';
import { api } from '@/api';
import type { Lang } from '@/i18n';
import { Button, Icon } from '@/components/ui';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { AccountMenu } from './AccountMenu';
import { useAuth } from '@/hooks/useAuth';

/** Языки интерфейса: short — подпись в шапке, label — полное название на своём языке */
const LANGS: Array<{ value: Lang; short: string; label: string }> = [
  { value: 'ru', short: 'RU', label: 'Русский' },
  { value: 'kk', short: 'KZ', label: 'Қазақша' },
  { value: 'en', short: 'EN', label: 'English' },
];

export function Header() {
  const { t, lang, setLang } = useT();
  const { setMode } = useViewMode();
  const navigate = useNavigate();
  const cp = useCityPath();
  const isMobile = useIsMobile();
  const { pathname } = useLocation();
  const mode = useNavMode(pathname);
  const user = useAuth();
  // с сервером роль задаёт аккаунт: вместо демо-переключателя — вход и личный кабинет
  const server = api.auth.required;
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [pathname, isMobile]);

  const switchMode = (m: 'client' | 'master') => {
    if (m === mode) return;
    setMode(m);
    navigate(m === 'master' ? '/dashboard' : cp('/'));
  };

  const clientLinks = [
    { to: cp('/catalog'), label: t('nav.catalog') },
    { to: cp('/map'), label: t('nav.map') },
    { to: cp('/promotions'), label: t('dash.nav.promotions') },
    // с сервером «Мои записи» — в меню личного кабинета; «Для бизнеса» не нужен мастеру и салону
    ...(server ? [] : [{ to: '/me', label: t('nav.bookings') }]),
    ...(server && user && user.role !== 'client' ? [] : [{ to: '/business', label: t('nav.business') }]),
  ];
  const masterLinks = [
    { to: '/dashboard', label: t('dash.nav.calendar'), end: true },
    { to: '/dashboard/bookings', label: t('dash.nav.bookings') },
    { to: '/dashboard/clients', label: t('dash.nav.clients') },
    { to: '/dashboard/services', label: t('dash.nav.services') },
    { to: '/dashboard/stats', label: t('dash.nav.stats') },
    ...(server ? [{ to: cp('/'), label: t('nav.toSite') }] : []),
  ];
  const links = mode === 'master' ? masterLinks : clientLinks;

  // мобильная шапка: «‹» на всех экранах, кроме главной; на вложенных — название экрана вместо логотипа
  const home = mode === 'master' ? '/dashboard' : cp('/');
  const goBack = useGoBack(home);
  const entity = useScreenEntity();
  const section = pathname.split('/').filter(Boolean)[api.meta.isCity(pathname.split('/')[1]) ? 1 : 0];
  const isHome = !section || pathname === '/dashboard';
  const screenTitle =
    section === 'salon' || section === 'master' ? entity : section === 'book' ? t('booking.step.short') : section === 'photo-search' ? t('photo.title') : null;

  return (
    <header className={`${s.header} on-dark`}>
      <a href="#main" className="skip-link">
        {t('nav.skip')}
      </a>
      <nav className={s.nav} aria-label={t('nav.main')}>
        {isMobile && !isHome && (
          <button type="button" className={s.back} onClick={goBack} aria-label={t('common.back')}>
            <Icon name="chevronLeft" size={22} />
          </button>
        )}
        {isMobile && screenTitle ? (
          <span className={s.screenTitle}>{screenTitle}</span>
        ) : (
          <Link to={home} className={s.logo} aria-label="Genesis">
            Genesis
            {mode === 'master' && <span className={s.logoBadge}>Business</span>}
          </Link>
        )}
        {mode === 'client' && !(isMobile && screenTitle) && <CitySwitcher />}
        <div className={s.links}>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={'end' in l ? Boolean(l.end) : false}>
              {l.label}
            </NavLink>
          ))}
        </div>
        <span className={s.spacer} />
        {!isMobile && (
          <div className={s.seg} role="group" aria-label={t('lang.label')}>
            {LANGS.map((l) => (
              <button key={l.value} type="button" aria-pressed={lang === l.value} onClick={() => setLang(l.value)} lang={l.value} aria-label={l.label}>
                {l.short}
              </button>
            ))}
          </div>
        )}
        <NotificationBell />
        {isMobile ? (
          <button type="button" className={s.burger} onClick={() => setMenu(true)} aria-label={t('nav.menu')} aria-expanded={menu} aria-haspopup="dialog">
            <Icon name="menu" size={22} />
          </button>
        ) : server ? (
          <AccountMenu />
        ) : (
          <div className={s.seg} role="group" aria-label={t('mode.label')}>
            <button type="button" aria-pressed={mode === 'client'} onClick={() => switchMode('client')} title={t('mode.client')}>
              <Icon name="user" size={15} />
              <span className={s.modeLong}>{t('mode.client')}</span>
              <span className="sr-only">{t('mode.client')}</span>
            </button>
            <button type="button" aria-pressed={mode === 'master'} onClick={() => switchMode('master')} title={t('mode.master')}>
              <Icon name="briefcase" size={15} />
              <span className={s.modeLong}>{t('mode.master')}</span>
              <span className="sr-only">{t('mode.master')}</span>
            </button>
          </div>
        )}
        {mode === 'client' && (
          <Button to={cp('/catalog?available_today=1')} size="sm" className={s.cta}>
            {t('nav.book')}
          </Button>
        )}
      </nav>
      {isMobile && (
        <MobileMenu
          open={menu}
          onClose={() => setMenu(false)}
          links={links}
          langs={LANGS}
          mode={mode}
          onMode={server ? undefined : switchMode}
          bookHref={cp('/catalog?available_today=1')}
        />
      )}
    </header>
  );
}
