/**
 * Единая точка доступа к данным. Компоненты импортируют только `api` отсюда.
 * Каждая функция возвращает Promise и при ошибке отклоняется объектом { detail: string } (как FastAPI).
 * Чтобы подключить Python-бэкенд — замените тела функций в этих модулях на http('GET', '/salons', …) из ./client.
 */
import { salons } from './salons';
import { masters } from './masters';
import { services } from './services';
import { reviews } from './reviews';
import { slots } from './slots';
import { search } from './search';
import { bookings } from './bookings';
import { favorites } from './favorites';
import { business } from './business';
import { meta } from './meta';
import { photoSearch } from './photoSearch';
import { agent } from './agent';

export const api = { salons, masters, services, reviews, slots, search, bookings, favorites, business, meta, photoSearch, agent };

export { toApiError, HttpError, API_URL, USE_MOCKS } from './client';
export { FREE_CANCEL_HOURS, FREE_RESCHEDULES, servicePriceTotal } from './bookings';
export { DEMO_SALON_ID } from './business';
export type { SalonDetails } from './salons';
export type { MasterDetails } from './masters';
export type { FavoriteKind } from './favorites';
export type { PhotoMatch } from './photoSearch';
export type { AgentOption } from './agent';
