import type { AppNotification, L10n } from './api';
import type { Key, Lang } from './i18n';
import { loc, when } from './format';

export { loc, when };

/** Заголовок и текст уведомления на языке приложения — по kind и data, как на сайте; иначе — текст сервера */
export function type(n: AppNotification, t: (k: Key) => string, lang: Lang): { title: string; body: string } {
  const d = n.data as { starts_at?: string; client?: string; master?: string; service?: L10n; by?: string; reason?: string; hours?: number };
  const service = loc(d.service, lang);
  const at = d.starts_at ? when(d.starts_at, lang) : '';
  const by = d.by === 'master' ? 'master' : 'client';
  const keys: Record<string, Key | undefined> = {
    booking_new: 'notif.booking_new',
    booking_pending: 'notif.booking_pending',
    booking_confirmed: 'notif.booking_confirmed',
    booking_cancelled: `notif.booking_cancelled.${by}` as Key,
    booking_moved: `notif.booking_moved.${by}` as Key,
    reminder: d.hours === 2 ? 'notif.reminder.2' : 'notif.reminder.24',
    schedule: 'notif.schedule',
  };
  const key = keys[n.kind];
  if (!key || n.kind === 'schedule') return { title: key ? t(key) : n.title, body: n.body };
  const who = n.kind === 'booking_new' || n.kind === 'booking_pending' || (by === 'client' && n.kind !== 'reminder' && n.kind !== 'booking_confirmed') ? d.client : d.master;
  const body = [who, service, at].filter(Boolean).join(' · ') + (d.reason ? ` — «${d.reason}»` : '');
  return { title: t(key), body: body || n.body };
}
