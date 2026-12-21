import { NavLink, useLocation } from 'react-router-dom';
import s from './BottomNav.module.css';
import { useT } from '@/i18n';
import { Icon, type IconName } from '@/components/ui';
import { useNavMode } from '@/hooks/useViewMode';
import { api } from '@/api';
import { useCityPath } from '@/hooks/useCity';

/** inline — в потоке страницы (экран карты), иначе закреплено внизу */
export function BottomNav({ inline }: { inline?: boolean }) {
  const { t } = useT();
  const { pathname } = useLocation();
  const mode = useNavMode(pathname);
  const cp = useCityPath();
  const items: Array<{ to: string; icon: IconName; label: string; end?: boolean }> =
    mode === 'master'
      ? [
          { to: '/dashboard', icon: 'calendar', label: t('dash.nav.calendar'), end: true },
          { to: '/dashboard/bookings', icon: 'list', label: t('dash.nav.bookings') },
          { to: '/dashboard/clients', icon: 'users', label: t('dash.nav.clients') },
          { to: '/dashboard/stats', icon: 'chart', label: t('dash.nav.stats') },
        ]
      : [
          { to: cp('/'), icon: 'home', label: t('nav.home'), end: true },
          { to: cp('/catalog'), icon: 'grid', label: t('nav.catalog') },
          { to: cp('/map'), icon: 'map', label: t('nav.map') },
          { to: '/me', icon: api.auth.required ? 'user' : 'calendar', label: api.auth.required ? t('account.short') : t('nav.bookings') },
        ];
  return (
    <nav className={`${s.bar} ${inline ? s.inline : ''} on-dark`} aria-label={t('nav.mobile')}>
      <ul className={s.list}>
        {items.map((it) => (
          <li key={it.to} style={{ display: 'contents' }}>
            <NavLink to={it.to} end={it.end}>
              <Icon name={it.icon} size={22} />
              {it.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
