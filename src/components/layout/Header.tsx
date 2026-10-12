import { NavLink, Link, useNavigate } from 'react-router-dom';
import s from './Header.module.css';
import { useT } from '@/i18n';
import { useViewMode } from '@/hooks/useViewMode';
import { Button, Icon } from '@/components/ui';

export function Header() {
  const { t, lang, setLang } = useT();
  const { mode, setMode } = useViewMode();
  const navigate = useNavigate();

  const switchMode = (m: 'client' | 'master') => {
    if (m === mode) return;
    setMode(m);
    navigate(m === 'master' ? '/dashboard' : '/');
  };

  const clientLinks = [
    { to: '/catalog', label: t('nav.catalog') },
    { to: '/map', label: t('nav.map') },
    { to: '/me', label: t('nav.bookings') },
    { to: '/business', label: t('nav.business') },
  ];
  const masterLinks = [
    { to: '/dashboard', label: t('dash.nav.calendar'), end: true },
    { to: '/dashboard/bookings', label: t('dash.nav.bookings') },
    { to: '/dashboard/clients', label: t('dash.nav.clients') },
    { to: '/dashboard/services', label: t('dash.nav.services') },
    { to: '/dashboard/stats', label: t('dash.nav.stats') },
  ];
  const links = mode === 'master' ? masterLinks : clientLinks;

  return (
    <header className={`${s.header} on-dark`}>
      <a href="#main" className="skip-link">
        {t('nav.skip')}
      </a>
      <nav className={s.nav} aria-label={t('nav.main')}>
        <Link to={mode === 'master' ? '/dashboard' : '/'} className={s.logo} aria-label="Genesis">
          Genesis<span className={s.dot}>.</span>
          {mode === 'master' && <span className={s.logoBadge}>Business</span>}
        </Link>
        <div className={s.links}>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={'end' in l ? Boolean(l.end) : false}>
              {l.label}
            </NavLink>
          ))}
        </div>
        <span className={s.spacer} />
        <div className={s.seg} role="group" aria-label={t('lang.label')}>
          <button type="button" aria-pressed={lang === 'ru'} onClick={() => setLang('ru')} lang="ru">
            RU
          </button>
          <button type="button" aria-pressed={lang === 'kk'} onClick={() => setLang('kk')} lang="kk">
            ҚАЗ
          </button>
        </div>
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
        {mode === 'client' && (
          <Button to="/catalog?available_today=1" size="sm" className={s.cta}>
            {t('nav.book')}
          </Button>
        )}
      </nav>
    </header>
  );
}
