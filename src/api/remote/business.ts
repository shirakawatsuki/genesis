import type { BookingExpanded, BusinessBookingsQuery, BusinessStats, Client, ClientHistory, Master, PrepayPolicy, Salon, Schedule, Service, TimeOff } from '@/types';
import { business as mock } from '../business';
import { http } from '../client';
import { storage } from '@/lib/storage';
import { dataName } from '@/lib/translit';
import { bookingL, masterL, salonL } from './l10n';

type ServiceEditable = Pick<Service, 'name' | 'price' | 'duration_min' | 'prepay_override' | 'is_active' | 'master_ids' | 'category' | 'description'>;

/** Кабинет на бэкенде: салона (вход владельца) или частного мастера (вход мастера) — api.auth. */
export const business = {
  async me(): Promise<{ kind: 'salon' | 'private' | 'staff'; salon: Salon | null; masters: Master[] }> {
    const r = await http<{ kind: 'salon' | 'private' | 'staff'; salon: Salon | null; masters: Master[] }>('GET', '/business/me');
    return { kind: r.kind, salon: r.salon ? salonL(r.salon) : null, masters: r.masters.map(masterL) };
  },
  async bookings(params: BusinessBookingsQuery): Promise<{ items: BookingExpanded[]; total: number }> {
    const r = await http<{ items: BookingExpanded[]; total: number }>('GET', '/business/bookings', { query: { ...params } });
    return { ...r, items: r.items.map(bookingL) };
  },
  async clientHistory(phone: string): Promise<ClientHistory> {
    const r = await http<ClientHistory>('GET', `/business/clients/${encodeURIComponent(phone)}`);
    return { ...r, name: dataName(r.name), bookings: r.bookings.map(bookingL) };
  },
  stats: (params: { from: string; to: string }) => http<BusinessStats>('GET', '/business/stats', { query: params }),
  async clients(): Promise<{ items: Client[]; total: number }> {
    const r = await http<{ items: Client[]; total: number }>('GET', '/business/clients');
    return { ...r, items: r.items.map((c) => ({ ...c, name: dataName(c.name) })) };
  },
  services: () => http<{ items: Service[]; total: number }>('GET', '/business/services'),
  updateService: (id: string, patch: Partial<ServiceEditable>) => http<Service>('PATCH', `/business/services/${id}`, { body: patch }),
  createService: (data: Pick<Service, 'name' | 'category' | 'description' | 'price' | 'duration_min' | 'prepay_override' | 'master_ids'>) => http<Service>('POST', '/business/services', { body: data }),
  postHotSlot: (slot: { master_id: string; service_id: string; starts_at: string; discount_pct: number; price: number }) => http<{ id: string }>('POST', '/business/hot-slots', { body: slot }),
  remindLapsed: (phones: string[]) => http<{ queued: number }>('POST', '/business/reminders', { body: { phones } }),
  photos: () => http<string[]>('GET', '/business/photos'),
  setPhotos: (list: string[]) => http<string[]>('PUT', '/business/photos', { body: list }),
  prepayPolicy: () => http<PrepayPolicy>('GET', '/business/prepay-policy'),
  updatePrepayPolicy: (p: PrepayPolicy) => http<PrepayPolicy>('PUT', '/business/prepay-policy', { body: p }),
  updateSchedule: (s: Schedule) => http<Schedule>('PUT', `/business/masters/${s.master_id}/schedule`, { body: s }),
  timeOff: () => http<TimeOff[]>('GET', '/business/time-off'),
  addTimeOff: (t: Omit<TimeOff, 'id'>) => http<TimeOff>('POST', '/business/time-off', { body: t }),
  removeTimeOff: (id: string) => http<void>('DELETE', `/business/time-off/${id}`),
  setAutoConfirm: (master_id: string, auto_confirm: boolean) => http<{ auto_confirm: boolean }>('PUT', `/business/masters/${master_id}/settings`, { body: { auto_confirm } }),
  setMasterPhone: (master_id: string, phone: string | null) => http<{ master_id: string; phone: string | null; has_account: boolean }>('PUT', `/business/masters/${master_id}/phone`, { body: { phone } }),
  /** примеры диалогов ИИ-администратора — статичные, как в демо */
  aiFeed: mock.aiFeed,
  createLead: (lead: { name: string; phone: string; kind: 'salon' | 'private' | 'home'; masters_count: number; district: string | null }) =>
    http<{ id: string; created_at: string }>('POST', '/leads', { body: lead }),
  /** данные на сервере не сбрасываются — забываем только то, что хранится на устройстве */
  async resetDemo(): Promise<void> {
    storage.clearAll();
  },
};
