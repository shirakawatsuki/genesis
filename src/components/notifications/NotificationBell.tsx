import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type AppNotification } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAuth } from '@/hooks/useAuth';
import { Icon } from '@/components/ui';
import { localize as l } from '@/lib/locale';
import { formatSlot } from '@/lib/format';
import { toIsoLocal } from '@/lib/dates';
import { cx } from '@/lib/cx';
import type { LocalizedText } from '@/types';
import s from './NotificationBell.module.css';

const POLL_MS = 60_000;
const BROWSER_KEY = 'genesis.browserNotify';

/** Системные уведомления браузера: поддерживаются, разрешены и не выключены в профиле */
export function browserNotifyState(): 'unsupported' | 'default' | 'denied' | 'on' | 'off' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission !== 'granted') return Notification.permission;
  try {
    return localStorage.getItem(BROWSER_KEY) === 'off' ? 'off' : 'on';
  } catch {
    return 'on';
  }
}

export function setBrowserNotify(on: boolean) {
  try {
    localStorage.setItem(BROWSER_KEY, on ? 'on' : 'off');
  } catch {
    /* хранилище недоступно — останется по умолчанию */
  }
}
const KINDS = new Set(['booking_new', 'booking_pending', 'booking_confirmed', 'booking_cancelled', 'booking_moved', 'reminder', 'promotion', 'schedule']);

/** Текст уведомления на языке интерфейса — по kind и data; если вид неизвестен — запасной текст сервера */
export function notificationText(n: AppNotification, t: ReturnType<typeof useT>['t']): { title: string; body: string } {
  if (!KINDS.has(n.kind)) return { title: n.title, body: n.body };
  const d = n.data as { starts_at?: string; client?: string; master?: string; service?: LocalizedText; by?: string; reason?: string; title?: string; hours?: number };
  const when = d.starts_at ? formatSlot(d.starts_at, t) : '';
  const service = d.service && Object.keys(d.service).length ? l(d.service) : '';
  const vars = { when, client: d.client ?? '', master: d.master ?? '', service, title: d.title ?? n.title };
  const variant = n.kind === 'booking_cancelled' || n.kind === 'booking_moved' ? `.${d.by === 'master' ? 'master' : 'client'}` : '';
  const title =
    n.kind === 'reminder' && (d.hours === 24 || d.hours === 2) ? t(`notif.reminder.h${d.hours}` as TKey) : t(`notif.${n.kind}${variant}.title` as TKey, vars);
  let body = t(`notif.${n.kind}${variant}.body` as TKey, vars);
  if (d.reason) body += ` — «${d.reason}»`;
  if (n.kind === 'promotion' || n.kind === 'schedule') body = n.body || body;
  return { title, body };
}

/** Колокольчик: уведомления аккаунта (с сервера), обновляются раз в минуту и при возвращении на вкладку */
export function NotificationBell() {
  const { t } = useT();
  const user = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const goRef = useRef<(n: AppNotification) => void>(() => undefined);

  const load = useCallback(async () => {
    if (!api.notifications.available()) return;
    try {
      const r = await api.notifications.list();
      setItems(r.items);
      setUnread(r.unread);
      // новые непрочитанные, пока вкладка в фоне, — системным уведомлением (первую загрузку не показываем)
      const fresh = seen.current ? r.items.filter((n) => !n.read && !seen.current!.has(n.id)) : [];
      seen.current = new Set(r.items.map((n) => n.id));
      if (fresh.length && document.visibilityState === 'hidden' && browserNotifyState() === 'on') {
        for (const n of fresh.slice(0, 3)) {
          const { title, body } = notificationText(n, t);
          const sys = new Notification(title, { body, tag: n.id, icon: '/favicon.svg' });
          sys.onclick = () => {
            window.focus();
            goRef.current(n);
            sys.close();
          };
        }
      }
    } catch {
      /* сеть пропала — покажем при следующем опросе */
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    load();
    const id = window.setInterval(load, POLL_MS);
    const onFocus = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [user, load]);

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

  if (!user || !api.auth.required) return null;

  const readAll = async () => {
    setItems((x) => x.map((n) => ({ ...n, read: true })));
    setUnread(0);
    await api.notifications.read().catch(() => undefined);
  };

  const go = async (n: AppNotification) => {
    setOpen(false);
    if (!n.read) {
      setItems((x) => x.map((y) => (y.id === n.id ? { ...y, read: true } : y)));
      setUnread((u) => Math.max(0, u - 1));
      api.notifications.read([n.id]).catch(() => undefined);
    }
    const business = user.role !== 'client' && n.kind !== 'reminder' && n.kind !== 'promotion' && !(n.data as { by?: string }).by?.startsWith('master');
    if (n.kind === 'promotion') nav(`/${user.city ?? 'almaty'}/promotions`);
    else if (n.kind === 'schedule') nav('/dashboard/schedule');
    else nav(business ? '/dashboard/bookings' : '/me');
  };
  goRef.current = go;

  return (
    <div className={s.wrap} ref={box}>
      <button type="button" className={s.bell} onClick={() => { setOpen((o) => !o); if (!open) load(); }} aria-expanded={open} aria-haspopup="true" aria-label={unread ? t('notif.labelUnread', { n: unread }) : t('notif.label')}>
        <Icon name="bell" size={19} />
        {unread > 0 && <span className={s.badge} aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className={s.panel} role="dialog" aria-label={t('notif.label')}>
          <div className={s.head}>
            <b>{t('notif.label')}</b>
            {unread > 0 && <button type="button" className={s.link} onClick={readAll}>{t('notif.readAll')}</button>}
          </div>
          {items.length === 0 ? (
            <p className={s.empty}>{t('notif.empty')}</p>
          ) : (
            <ul className={s.list}>
              {items.map((n) => {
                const { title, body } = notificationText(n, t);
                return (
                  <li key={n.id}>
                    <button type="button" className={cx(s.item, !n.read && s.unread)} onClick={() => go(n)}>
                      <span className={s.dot} aria-hidden="true" />
                      <span className={s.text}>
                        <b>{title}</b>
                        <span>{body}</span>
                        <time dateTime={n.created_at}>{formatSlot(toIsoLocal(n.created_at), t)}</time>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
