import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAuth } from '@/hooks/useAuth';
import { Icon } from '@/components/ui';
import { displayPhone } from '@/lib/phone';
import s from './AccountMenu.module.css';

/** Пункты личного кабинета по роли аккаунта — общие для шапки и мобильного меню */
export function accountLinks(user: NonNullable<ReturnType<typeof useAuth>>) {
  const items: Array<{ to: string; key: TKey; icon: 'calendar' | 'settings' | 'briefcase' | 'shield' }> = [
    { to: '/me', key: 'account.cabinet', icon: 'calendar' },
    { to: '/me?tab=profile', key: 'account.profile', icon: 'settings' },
  ];
  if (user.role === 'owner') items.push({ to: '/dashboard', key: 'account.salon', icon: 'briefcase' });
  if (user.role === 'master') items.push({ to: '/dashboard', key: 'account.master', icon: 'briefcase' });
  if (user.is_admin) items.push({ to: '/admin', key: 'account.admin', icon: 'shield' });
  return items;
}

function initials(name: string, phone: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') : phone.slice(-2);
}

/** Аватар аккаунта: загруженное фото или инициалы на градиенте */
export function UserAvatar({ user, size = 32 }: { user: { name: string; phone: string; avatar?: string | null }; size?: number }) {
  return (
    <span className={s.avatar} style={{ width: size, height: size, fontSize: Math.round(size * 0.37) }} aria-hidden="true">
      {user.avatar ? <img src={user.avatar} alt="" /> : initials(user.name, user.phone)}
    </span>
  );
}

/**
 * Вход и личный кабинет в шапке (только с сервером): гость — «Войти», вошедший — меню с разделами по роли.
 * Заменяет демо-переключатель «Вид клиента / Вид мастера»: роль определяет аккаунт.
 */
export function AccountMenu() {
  const { t } = useT();
  const user = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!api.auth.required) return null;
  if (!user)
    return (
      <Link to="/me?login=1" className={s.login}>
        <Icon name="user" size={16} />
        {t('auth.login')}
      </Link>
    );

  const first = (user.name || '').trim().split(/\s+/)[0] || displayPhone(user.phone);
  return (
    <div className={s.wrap} ref={box}>
      <button type="button" className={s.trigger} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label={t('account.label', { name: first })}>
        <UserAvatar user={user} />
        <span className={s.name}>{first}</span>
        <Icon name="chevronDown" size={14} />
      </button>
      {open && (
        <div className={s.panel} role="menu">
          <div className={s.who}>
            <b>{user.name || displayPhone(user.phone)}</b>
            <span>{displayPhone(user.phone)} · {t(`account.role.${user.is_admin ? 'admin' : user.role}` as TKey)}</span>
          </div>
          {accountLinks(user).map((l) => (
            <Link key={l.key} to={l.to} role="menuitem" className={s.item}>
              <Icon name={l.icon} size={17} />
              {t(l.key)}
            </Link>
          ))}
          <button type="button" role="menuitem" className={s.item} onClick={() => api.auth.logout()}>
            <Icon name="arrowRight" size={17} />
            {t('auth.logout')}
          </button>
        </div>
      )}
    </div>
  );
}
