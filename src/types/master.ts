import type { PrepayPolicy } from './prepay';
import type { Category, City, District, ID, LocalizedText, Photo, TattooStyle, TimeRange } from './common';

export interface Master {
  id: ID;
  /** null — частный мастер без салона */
  salon_id: ID | null;
  /** город — у мастера салона совпадает с городом салона */
  city: City;
  name: string;
  role: LocalizedText;
  categories: Category[];
  experience_years: number;
  rating: number;
  reviews_count: number;
  bio: LocalizedText;
  /** стили тату-мастера; для остальных — [] */
  styles: TattooStyle[];
  /** специализация мастера маникюра (теги для поиска по фото); для остальных — [] */
  nail_tags: import('./nails').NailTag[];
  /** специализация для поиска по фото во всех категориях (теги из src/data/photoTags.ts) */
  spec_tags: string[];
  avatar: Photo;
  portfolio: Photo[];
  service_ids: ID[];
  /** 1 = пн … 7 = вс */
  working_days: number[];
  working_hours: TimeRange;
  /** перерыв, напр. обед */
  break_hours: TimeRange | null;
  /** выезжает к клиенту домой */
  home_visit: boolean;
  /** Для частных мастеров — своя точка на карте. У мастера салона — null (берётся адрес салона). */
  district: District | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  /** правило предоплаты частного мастера; у мастера салона — null (действует правило салона) */
  prepay_policy: PrepayPolicy | null;
  /** записи подтверждаются сразу; false — мастер подтверждает каждую сам (только с сервером) */
  auto_confirm?: boolean;
}
