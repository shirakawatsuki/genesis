import type { BookingExpanded, Master, Salon, SearchItem } from '@/types';
import { dataAddress, dataName } from '@/lib/translit';

/**
 * Бэкенд хранит имена и адреса как есть (кириллицей), как и моки. В английской версии сайт показывает
 * их латиницей — то же преобразование, что делает мок-слой (src/api/db.ts).
 */
export const salonL = (s: Salon): Salon => ({ ...s, name: dataName(s.name), address: dataAddress(s.address) });
export const masterL = (m: Master): Master => ({ ...m, name: dataName(m.name), address: m.address ? dataAddress(m.address) : m.address });
export const itemL = (i: SearchItem): SearchItem => ({
  ...i,
  name: dataName(i.name),
  address: dataAddress(i.address),
  salon: i.salon ? salonL(i.salon) : null,
  master: i.master ? masterL(i.master) : null,
});
export const bookingL = (b: BookingExpanded): BookingExpanded => ({
  ...b,
  client_name: dataName(b.client_name),
  master: masterL(b.master),
  salon: b.salon ? salonL(b.salon) : null,
});
