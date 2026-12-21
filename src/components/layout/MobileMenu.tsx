import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useT, type Lang, type TKey } from '@/i18n';
import { useCity } from '@/hooks/useCity';
import { api } from '@/api';
import { Button, Icon, Modal } from '@/components/ui';
import { switchCityPath } from './CitySwitcher';
import { OPEN_AGENT } from '@/components/agent/AgentLauncher';
import s from './MobileMenu.module.css';
import { useAuth } from '@/hooks/useAuth';
import { accountLinks } from './AccountMenu';
import { displayPhone } from '@/lib/phone';

interface Props {
  open: boolean;
  onClose: () => void;
  links: Array<{ to: string; label: string; end?: boolean }>;
  langs: Array<{ value: Lang; short: string; label: string }>;
  mode: 'client' | 'master';
  /** нет — режим задаёт аккаунт (с сервером): вместо переключателя — вход и личный кабинет */
  onMode?: (m: 'client' | 'master') => void;
  bookHref: string;
}

/** Мобильное меню (бургер): разделы, город, язык и режим — крупными кнопками ≥ 44px */
export function MobileMenu({ open, onClose, links, langs, mode, onMode, bookHref }: Props) {
  const { t, lang, setLang } = useT();
  const { city, setCity } = useCity();
  const loc = useLocation();
  const navigate = useNavigate();
  const user = useAuth();

  const pickCity = (c: typeof city) => {
    if (c !== city) {
      setCity(c);
      const next = switchCityPath(loc.pathname, loc.search, c);
      if (next) navigate(next);
    }
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={t('nav.menu')} drawer>
      <nav aria-label={t('nav.main')}>
        <ul className={s.links}>
          {links.map((l) => (
            <li key={l.to}>
              <NavLink to={l.to} end={l.end} onClick={onClose} className={s.link}>
                {l.label}
                <Icon name="chevronRight" size={18} />
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {mode === 'client' && (
        <button type="button" className={s.agentBtn} onClick={() => { onClose(); window.dispatchEvent(new Event(OPEN_AGENT)); }}>
          <span aria-hidden="true"><Icon name="sparkles" size={18} /></span>
          {t('agent.menu')}
        </button>
      )}

      {mode === 'client' && (
        <section className={s.group} aria-labelledby="mm-city">
          <h3 id="mm-city">{t('city.label')}</h3>
          <div className={s.seg}>
            {api.meta.cities().map((c) => (
              <button key={c.id} type="button" aria-pressed={city === c.id} onClick={() => pickCity(c.id)}>
                <Icon name="pin" size={16} />
                {t(`city.${c.id}` as TKey)}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className={s.group} aria-labelledby="mm-lang">
        <h3 id="mm-lang">{t('lang.label')}</h3>
        <div className={s.seg}>
          {langs.map((l) => (
            <button key={l.value} type="button" aria-pressed={lang === l.value} onClick={() => setLang(l.value)} lang={l.value} aria-label={l.label}>
              {l.short}
            </button>
          ))}
        </div>
      </section>

      {onMode ? (
        <section className={s.group} aria-labelledby="mm-mode">
          <h3 id="mm-mode">{t('mode.label')}</h3>
          <div className={s.seg}>
            {(['client', 'master'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => { onMode(m); onClose(); }}>
                <Icon name={m === 'client' ? 'user' : 'briefcase'} size={16} />
                {t(`mode.${m}`)}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className={s.group} aria-labelledby="mm-account">
          <h3 id="mm-account">{user ? user.name || displayPhone(user.phone) : t('account.title')}</h3>
          <ul className={s.links}>
            {(user ? accountLinks(user) : [{ to: '/me?login=1', key: 'auth.login' as const, icon: 'user' as const }]).map((l) => (
              <li key={l.key}>
                <Link to={l.to} onClick={onClose} className={s.link}>
                  <span className={s.linkLabel}><Icon name={l.icon} size={18} />{t(l.key)}</span>
                  <Icon name="chevronRight" size={18} />
                </Link>
              </li>
            ))}
            {user && (
              <li>
                <button type="button" className={s.link} onClick={() => { api.auth.logout(); onClose(); }}>
                  {t('auth.logout')}
                </button>
              </li>
            )}
          </ul>
        </section>
      )}

      {mode === 'client' && (
        <Button to={bookHref} block className={s.cta} onClick={onClose}>
          {t('nav.book')}
        </Button>
      )}
    </Modal>
  );
}
