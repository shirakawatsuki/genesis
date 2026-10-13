import { NavLink, Link, useNavigate } from 'react-router-dom';
import s from './Header.module.css';
import { useT } from '@/i18n';
import { useViewMode } from '@/hooks/useViewMode';
import { useCityPath } from '@/hooks/useCity';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { CitySwitcher } from './CitySwitcher';
import { HeaderDropdown } from './HeaderDropdown';
import type { Lang } from '@/i18n';
import { Button, Icon } from '@/components/ui';

/** Языки интерфейса: short — подпись в шапке, label — полное название на своём языке */
const LANGS: Array<{ value: Lang; short: string; label: string }> = [
  { value: 'ru', short: 'RU', label: 'Русский' },
  { value: 'kk', short: 'ҚАЗ', label: 'Қазақша' },
  { value: 'en', short: 'EN', label: 'English' },
];

export function Header() {
  const { t, lang, setLang } = useT();
  const { mode, setMode } = useViewMode();
  const navigate = useNavigate();
  const cp = useCityPath();
  const isMobile = useIsMobile();

  const switchMode = (m: 'client' | 'master') => {
    if (m === mode) return;
    setMode(m);
    navigate(m === 'master' ? '/dashboard' : cp('/'));
  };

  const clientLinks = [
    { to: cp('/catalog'), label: t('nav.catalog') },
    { to: cp('/map'), label: t('nav.map') },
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
        <Link to={mode === 'master' ? '/dashboard' : cp('/')} className={s.logo} aria-label="Genesis">
          Genesis<span className={s.dot}>.</span>
          {mode === 'master' && <span className={s.logoBadge}>Business</span>}
        </Link>
        {mode === 'client' && <CitySwitcher />}
        <div className={s.links}>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={'end' in l ? Boolean(l.end) : false}>
              {l.label}
            </NavLink>
          ))}
        </div>
        <span className={s.spacer} />
        {isMobile ? (
          <HeaderDropdown<Lang>
            value={lang}
            label={t('lang.label')}
            display={LANGS.find((l) => l.value === lang)!.short}
            align="right"
            options={LANGS.map((l) => ({ value: l.value, label: l.label, lang: l.value }))}
            onChange={setLang}
          />
        ) : (
          <div className={s.seg} role="group" aria-label={t('lang.label')}>
            {LANGS.map((l) => (
              <button key={l.value} type="button" aria-pressed={lang === l.value} onClick={() => setLang(l.value)} lang={l.value} aria-label={l.label}>
                {l.short}
              </button>
            ))}
          </div>
        )}
        {isMobile ? (
          <button
            type="button"
            className={s.modeBtn}
            onClick={() => switchMode(mode === 'master' ? 'client' : 'master')}
            aria-label={mode === 'master' ? t('mode.client') : t('mode.master')}
            title={mode === 'master' ? t('mode.client') : t('mode.master')}
          >
            <Icon name={mode === 'master' ? 'user' : 'briefcase'} size={18} />
          </button>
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
    </header>
  );
}
