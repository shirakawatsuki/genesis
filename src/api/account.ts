/**
 * Удаление аккаунта и данных клиента.
 * С бэкендом — DELETE /auth/me (сервер обезличивает прошедшие записи), на моках — данные, сохранённые на этом устройстве.
 * В обоих режимах сначала нужно отменить предстоящие записи (409).
 */
import { db } from './db';
import { authToken, delay, fail, http, USE_MOCKS } from './client';
import { auth } from './remote/auth';
import { isoToMs } from '@/lib/dates';
import { storage } from '@/lib/storage';

/** всё, что сайт хранит о клиенте в браузере */
const LOCAL_KEYS = ['client_profile', 'my_phones', 'favorites', 'agent_client', 'booking_tokens'];

function clearLocal() {
  LOCAL_KEYS.forEach((k) => storage.remove(k));
}

export const account = {
  async deleteMe(): Promise<void> {
    if (!USE_MOCKS) {
      if (!authToken.get()) return fail(401, 'Войдите по номеру телефона');
      await http('DELETE', '/auth/me');
      clearLocal();
      await auth.logout().catch(() => undefined);
      return;
    }
    const phones = new Set(storage.get<string[]>('my_phones', []) ?? []);
    const mine = db.createdBookingIds();
    const upcoming = db.bookings().some((b) => mine.has(b.id) && phones.has(b.phone) && b.status === 'confirmed' && isoToMs(b.ends_at) > Date.now());
    if (upcoming) return fail(409, 'Сначала отмените предстоящие записи — мастер ждёт вас.');
    db.removeCreatedBookings(phones);
    clearLocal();
    return delay(undefined, 400);
  },
};
