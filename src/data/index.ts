/**
 * Моки. Импортируются ТОЛЬКО слоем src/api/ — компоненты сюда не ходят.
 * При подключении бэкенда этот каталог можно удалить.
 */
export { SALONS_SEED, SALON_IDS } from './salons';
export { MASTERS, PRIVATE_PRICE_LEVEL } from './masters';
export { SERVICES } from './services';
export { REVIEWS } from './reviews';
export { CLIENT_POOL, DEMO_CLIENT } from './clients';
export { DISTRICTS, ALMATY_CENTER } from './districts';
export { CATEGORIES } from './categories';
export { generateSeedBookings } from './bookings.seed';

