import type { BookingCreate, BookingExpanded, BookingStatus, Paginated, PaymentMethod } from '@/types';
import { DEMO_CLIENT } from '@/data';
import { authToken, http, HttpError } from '../client';
import { normalizePhone } from '@/lib/phone';
import { storage } from '@/lib/storage';
import { dataName } from '@/lib/translit';
import { bookingL } from './l10n';

/**
 * Гость записывается без входа: сервер отдаёт manage_token, он хранится на устройстве
 * и уходит в заголовке X-Booking-Token при просмотре, переносе, оплате и отмене.
 * После входа по номеру записи приходят с сервера все сразу (GET /bookings).
 */
const TOKENS = 'booking_tokens';
const tokens = (): Record<string, string> => storage.get<Record<string, string>>(TOKENS, {}) ?? {};
const headersFor = (id: string): Record<string, string> => (tokens()[id] ? { 'X-Booking-Token': tokens()[id] } : {});

export const bookings = {
  async create(body: BookingCreate): Promise<BookingExpanded> {
    const r = await http<BookingExpanded & { manage_token: string }>('POST', '/bookings', { body });
    const { manage_token, ...b } = r;
    storage.set(TOKENS, { ...tokens(), [b.id]: manage_token });
    storage.set('client_profile', { name: b.client_name, phone: normalizePhone(body.phone) });
    return bookingL(b);
  },

  async get(id: string): Promise<BookingExpanded> {
    return bookingL(await http<BookingExpanded>('GET', `/bookings/${id}`, { headers: headersFor(id) }));
  },

  async listMine(): Promise<Paginated<BookingExpanded>> {
    if (authToken.get()) {
      const r = await http<Paginated<BookingExpanded>>('GET', '/bookings');
      // записи, сделанные на этом устройстве на другой номер, тоже показываем
      const extra = await this.guestBookings(new Set(r.items.map((b) => b.id)));
      const items = [...r.items.map(bookingL), ...extra].sort((a, b) => (a.starts_at < b.starts_at ? 1 : -1));
      return { items, total: items.length };
    }
    const items = (await this.guestBookings(new Set())).sort((a, b) => (a.starts_at < b.starts_at ? 1 : -1));
    return { items, total: items.length };
  },

  async guestBookings(skip: Set<string>): Promise<BookingExpanded[]> {
    const ids = Object.keys(tokens()).filter((id) => !skip.has(id));
    const got = await Promise.all(
      ids.map((id) =>
        this.get(id).catch((e) => {
          // запись удалили на сервере — забываем её токен
          if (e instanceof HttpError && (e.status === 404 || e.status === 403)) {
            const t = tokens();
            delete t[id];
            storage.set(TOKENS, t);
          }
          return null;
        }),
      ),
    );
    return got.filter((b): b is BookingExpanded => !!b);
  },

  /** reason — причина, если переносит мастер (её увидит клиент) */
  async reschedule(id: string, starts_at: string, reason = ''): Promise<BookingExpanded> {
    return bookingL(await http<BookingExpanded>('PATCH', `/bookings/${id}`, { body: { starts_at, reason }, headers: headersFor(id) }));
  },

  /** мастер или салон подтверждает запись */
  async confirm(id: string): Promise<BookingExpanded> {
    return bookingL(await http<BookingExpanded>('POST', `/bookings/${id}/confirm`));
  },

  async pay(id: string, method: PaymentMethod): Promise<BookingExpanded> {
    return bookingL(await http<BookingExpanded>('POST', `/bookings/${id}/pay`, { body: { method }, headers: headersFor(id) }));
  },

  /** кто отменяет (клиент или мастер), сервер определяет по аккаунту; reason увидит другая сторона */
  async cancel(id: string, reason = '', _asMaster = false): Promise<{ booking: BookingExpanded; deposit_refunded: boolean }> {
    const r = await http<{ booking: BookingExpanded; deposit_refunded: boolean }>('POST', `/bookings/${id}/cancel`, { body: { reason }, headers: headersFor(id) });
    return { ...r, booking: bookingL(r.booking) };
  },

  async setStatus(id: string, status: BookingStatus): Promise<BookingExpanded> {
    return bookingL(await http<BookingExpanded>('PATCH', `/bookings/${id}`, { body: { status } }));
  },

  demoClient: () => ({ ...DEMO_CLIENT, name: dataName(DEMO_CLIENT.name) }),

  profile(): { name: string; phone: string } | null {
    return storage.get<{ name: string; phone: string }>('client_profile') ?? null;
  },
};
