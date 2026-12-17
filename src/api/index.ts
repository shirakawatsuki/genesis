/**
 * Единая точка доступа к данным. Компоненты импортируют только `api` отсюда.
 * Каждая функция возвращает Promise и при ошибке отклоняется объектом { detail: string } (как FastAPI).
 *
 * VITE_USE_MOCKS=false — данные с Python-бэкенда (backend/, реализации в ./remote), иначе — моки.
 * Поиск по фото и ИИ-помощник пока считают на моках в браузере в обоих режимах (данные те же — из одного сида).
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
import { USE_MOCKS } from './client';
import * as remote from './remote/catalog';
import { bookings as remoteBookings } from './remote/bookings';
import { favorites as remoteFavorites } from './remote/favorites';
import { business as remoteBusiness } from './remote/business';
import { auth } from './remote/auth';
import { account } from './account';
import { notifications } from './remote/notifications';
import { analytics } from './remote/analytics';
import { promotions } from './remote/promotions';

const mocks = { salons, masters, services, reviews, slots, search, bookings, favorites, business };
const server: typeof mocks = { ...remote, bookings: remoteBookings, favorites: remoteFavorites, business: remoteBusiness };

export const api = { ...(USE_MOCKS ? mocks : server), meta, photoSearch, agent, auth, account, notifications, analytics, promotions };

export { toApiError, HttpError, API_URL, USE_MOCKS } from './client';
export type { AppNotification, NotificationKind } from './remote/notifications';
export type { AuthUser, ActivityItem, NotifyPrefs, RegisterInput } from './remote/auth';
export { FREE_CANCEL_HOURS, FREE_RESCHEDULES, servicePriceTotal } from './bookings';
export { DEMO_SALON_ID } from './business';
export type { SalonDetails } from './salons';
export type { MasterDetails } from './masters';
export type { FavoriteKind } from './favorites';
export type { PhotoMatch } from './photoSearch';
export type { AgentOption } from './agent';
