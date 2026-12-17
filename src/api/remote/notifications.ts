import { authToken, http, USE_MOCKS } from '../client';

export type NotificationKind = 'booking_new' | 'booking_pending' | 'booking_confirmed' | 'booking_cancelled' | 'booking_moved' | 'reminder' | 'promotion' | 'schedule';

export interface AppNotification {
  id: string;
  kind: NotificationKind | string;
  /** запасной текст по-русски; интерфейс строит фразу на своём языке по kind и data */
  title: string;
  body: string;
  data: Record<string, unknown>;
  read: boolean;
  created_at: string;
}

/** Уведомления аккаунта (только с сервером: в демо без сервера аккаунтов нет) */
export const notifications = {
  available: () => !USE_MOCKS && !!authToken.get(),
  list: (limit = 30) => http<{ items: AppNotification[]; unread: number }>('GET', '/notifications', { query: { limit } }),
  read: (ids?: string[]) => http<void>('POST', '/notifications/read', { body: { ids: ids ?? null } }),
};
