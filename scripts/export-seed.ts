/**
 * Выгрузка демо-данных из src/data в backend/seed/seed.json.gz — бэкенд загружает их в базу.
 * Запуск: npm run seed:export
 * Демо-записи генерируются относительно сегодняшней даты; бэкенд сдвигает их на дату загрузки (anchor_date).
 */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { SALONS_SEED, MASTERS, SERVICES, REVIEWS, CLIENT_POOL, DEMO_CLIENT, PRIVATE_PRICE_LEVEL, generateSeedBookings } from '../src/data';
import { addDays, nowAlmaty } from '../src/lib/dates';

const now = nowAlmaty();
// записи на «сегодня» до текущего момента тоже нужны — считаем, что день ещё не начался
const clock = { date: now.date, minutes: 0 };
const salons = SALONS_SEED.map((s) => ({ ...s, masters_count: undefined, min_price: undefined }));
const masters = MASTERS.map((m) => ({
  ...m,
  price_level: m.salon_id ? null : PRIVATE_PRICE_LEVEL[m.id] ?? 2,
}));
const all = generateSeedBookings(MASTERS, SALONS_SEED.map((s) => ({ ...s, min_price: 0, masters_count: 0 })), SERVICES, clock);

// для статистики кабинета хватает последних 35 дней
const bookings = all.filter((b) => b.starts_at.slice(0, 10) >= addDays(now.date, -35));

const out = { anchor_date: now.date, salons, masters, services: SERVICES, reviews: REVIEWS, clients: CLIENT_POOL, demo_client: DEMO_CLIENT, bookings };
writeFileSync('backend/seed/seed.json.gz', gzipSync(JSON.stringify(out), { level: 9 }));
console.log(`seed.json.gz: ${salons.length} salons, ${masters.length} masters, ${SERVICES.length} services, ${REVIEWS.length} reviews, ${bookings.length} bookings, anchor ${now.date}`);
