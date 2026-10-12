import type { Category, District, TimeRange } from '@/types';
import { SALON_IDS } from './salons';

/** Описание мастеров для генерации. Все люди вымышленные. */
export interface MasterSeed {
  key: string;
  salon: keyof typeof SALON_IDS | null;
  name: string;
  role: string;
  categories: Category[];
  experience_years: number;
  rating: number;
  reviews_count: number;
  bio: string;
  /** коды услуг из SERVICE_TEMPLATES */
  services: string[];
  working_days: number[];
  working_hours: TimeRange;
  home_visit?: boolean;
  /** только для частных мастеров */
  place?: { district: District; address: string; lat: number; lng: number; price_level: 1 | 2 | 3 };
}

const WD = [1, 2, 3, 4, 5];
const TS = [2, 3, 4, 5, 6];
const MIX = [1, 3, 5, 6, 7];
const WE = [3, 4, 5, 6, 7];
const ALL = [1, 2, 3, 4, 5, 6, 7];

export const MASTER_SEEDS: MasterSeed[] = [
  // Lumière Studio — 5
  { key: 'lum1', salon: 'lumiere', name: 'Алина Кенжебаева', role: 'Колорист', categories: ['hair'], experience_years: 8, rating: 4.9, reviews_count: 96, bio: 'Сложные окрашивания и блонд без желтизны. Обучалась в Милане, ведёт курсы для колористов.', services: ['hair_color', 'hair_balayage', 'hair_care'], working_days: TS, working_hours: { start: '10:00', end: '20:00' } },
  { key: 'lum2', salon: 'lumiere', name: 'Мирас Абенов', role: 'Стилист-парикмахер', categories: ['hair'], experience_years: 6, rating: 4.8, reviews_count: 71, bio: 'Женские и мужские стрижки, короткие формы, пикси. Подбирает стрижку под тип волос и образ жизни.', services: ['hair_cut', 'hair_style', 'hair_care'], working_days: WD, working_hours: { start: '11:00', end: '21:00' } },
  { key: 'lum3', salon: 'lumiere', name: 'Сабина Ли', role: 'Визажист', categories: ['makeup'], experience_years: 5, rating: 4.9, reviews_count: 58, bio: 'Свадебные и вечерние образы, съёмочный макияж. Работает с азиатским типом век.', services: ['makeup_day', 'makeup_evening', 'makeup_wedding'], working_days: WE, working_hours: { start: '09:00', end: '19:00' } },
  { key: 'lum4', salon: 'lumiere', name: 'Наталья Волкова', role: 'Косметолог', categories: ['face'], experience_years: 11, rating: 5.0, reviews_count: 83, bio: 'Медицинское образование, работает с проблемной и чувствительной кожей. Чистки без боли и покраснений.', services: ['face_clean', 'face_massage', 'face_peel'], working_days: MIX, working_hours: { start: '10:00', end: '19:00' } },
  { key: 'lum5', salon: 'lumiere', name: 'Әйгерім Сатпаева', role: 'Стилист по причёскам', categories: ['hair'], experience_years: 4, rating: 4.7, reviews_count: 34, bio: 'Вечерние и свадебные причёски, локоны и голливудская волна.', services: ['hair_style', 'hair_evening'], working_days: WE, working_hours: { start: '10:00', end: '20:00' } },

  // Сая Beauty Room — 3 (демо-кабинет)
  { key: 'saya1', salon: 'saya', name: 'Жанна Сейтова', role: 'Мастер маникюра', categories: ['nails'], experience_years: 9, rating: 4.9, reviews_count: 64, bio: 'Владелица салона. Аппаратный маникюр и сложный дизайн, более 4000 работ.', services: ['nails_gel', 'nails_basic', 'nails_pedi', 'nails_design'], working_days: [1, 2, 3, 4, 5, 6], working_hours: { start: '09:00', end: '19:00' } },
  { key: 'saya2', salon: 'saya', name: 'Мадина Рахимова', role: 'Бровист, лэшмейкер', categories: ['brows'], experience_years: 4, rating: 4.8, reviews_count: 47, bio: 'Архитектура бровей и ламинирование. Обучалась у топ-мастеров Сеула.', services: ['brows_shape', 'brows_lami', 'lash_lami', 'lash_ext'], working_days: TS, working_hours: { start: '10:00', end: '20:00' } },
  { key: 'saya3', salon: 'saya', name: 'Асель Бекова', role: 'Визажист', categories: ['makeup', 'brows'], experience_years: 6, rating: 4.7, reviews_count: 27, bio: 'Дневной и вечерний макияж, коррекция бровей. По выходным — выездные свадебные сборы.', services: ['makeup_day', 'makeup_evening', 'brows_shape'], working_days: MIX, working_hours: { start: '11:00', end: '21:00' } },

  // Tulpar Barbershop — 3
  { key: 'tul1', salon: 'tulpar', name: 'Диас Тулеуов', role: 'Барбер', categories: ['barber'], experience_years: 7, rating: 5.0, reviews_count: 142, bio: 'Фейды и текстурные стрижки. Работал в Дубае, призёр городского баттла барберов.', services: ['barber_cut', 'barber_combo', 'barber_beard', 'barber_shave'], working_days: TS, working_hours: { start: '10:00', end: '22:00' } },
  { key: 'tul2', salon: 'tulpar', name: 'Ерлан Мусин', role: 'Барбер', categories: ['barber'], experience_years: 3, rating: 4.8, reviews_count: 88, bio: 'Классика и кроп, аккуратные детские стрижки.', services: ['barber_cut', 'barber_combo', 'barber_kids'], working_days: MIX, working_hours: { start: '12:00', end: '22:00' } },
  { key: 'tul3', salon: 'tulpar', name: 'Тимур Ахметов', role: 'Старший барбер', categories: ['barber'], experience_years: 10, rating: 4.9, reviews_count: 71, bio: 'Борода — его специализация. Королевское бритьё с горячим полотенцем.', services: ['barber_cut', 'barber_beard', 'barber_shave', 'barber_combo'], working_days: WD, working_hours: { start: '10:00', end: '19:00' } },

  // Nail Garden — 2
  { key: 'gar1', salon: 'garden', name: 'Гульназ Омарова', role: 'Мастер маникюра', categories: ['nails'], experience_years: 5, rating: 4.7, reviews_count: 52, bio: 'Укрепление и выравнивание, нюдовые покрытия.', services: ['nails_gel', 'nails_basic', 'nails_ext'], working_days: [1, 2, 3, 4, 5, 6], working_hours: { start: '09:00', end: '18:00' } },
  { key: 'gar2', salon: 'garden', name: 'Светлана Пак', role: 'Мастер педикюра', categories: ['nails'], experience_years: 12, rating: 4.8, reviews_count: 44, bio: 'Медицинский и аппаратный педикюр, работа с проблемными стопами.', services: ['nails_pedi', 'nails_basic', 'nails_gel'], working_days: [2, 3, 4, 5, 6], working_hours: { start: '11:00', end: '20:00' } },

  // Velvet Brow Bar — 2
  { key: 'vel1', salon: 'velvet', name: 'Камила Жунусова', role: 'Бровист', categories: ['brows'], experience_years: 5, rating: 4.9, reviews_count: 49, bio: 'Натуральные пушистые брови, ламинирование без «эффекта клея».', services: ['brows_shape', 'brows_lami', 'lash_lami'], working_days: ALL.slice(0, 6), working_hours: { start: '10:00', end: '20:00' } },
  { key: 'vel2', salon: 'velvet', name: 'Инкар Нурланова', role: 'Лэшмейкер, визажист', categories: ['brows', 'makeup'], experience_years: 3, rating: 4.7, reviews_count: 38, bio: 'Наращивание ресниц 2D и экспресс-макияж.', services: ['lash_ext', 'lash_lami', 'makeup_day'], working_days: [2, 3, 4, 5, 6, 7], working_hours: { start: '10:00', end: '20:00' } },

  // Ақ Желкен Spa — 2
  { key: 'ak1', salon: 'akzhelken', name: 'Гаухар Оспанова', role: 'Косметолог-эстетист', categories: ['face'], experience_years: 8, rating: 4.7, reviews_count: 31, bio: 'Уходовые программы и пилинги, домашний уход по типу кожи.', services: ['face_clean', 'face_massage', 'face_peel'], working_days: WD, working_hours: { start: '10:00', end: '19:00' } },
  { key: 'ak2', salon: 'akzhelken', name: 'Элина Ким', role: 'Мастер депиляции', categories: ['epilation'], experience_years: 4, rating: 4.6, reviews_count: 23, bio: 'Шугаринг и воск, в том числе для мужчин.', services: ['epil_legs_low', 'epil_legs_full', 'epil_arm', 'epil_bikini'], working_days: [2, 3, 4, 5, 6], working_hours: { start: '10:00', end: '20:00' } },

  // Grace Hair Lab — 3
  { key: 'gr1', salon: 'grace', name: 'Ольга Соколова', role: 'Парикмахер-универсал', categories: ['hair'], experience_years: 15, rating: 4.8, reviews_count: 61, bio: 'Стрижки для всей семьи и окрашивание седины.', services: ['hair_cut', 'hair_color', 'hair_style'], working_days: WD, working_hours: { start: '09:00', end: '18:00' } },
  { key: 'gr2', salon: 'grace', name: 'Динара Касымова', role: 'Колорист', categories: ['hair'], experience_years: 6, rating: 4.7, reviews_count: 39, bio: 'Балаяж и мелирование по доступной цене.', services: ['hair_color', 'hair_balayage', 'hair_care'], working_days: TS, working_hours: { start: '10:00', end: '20:00' } },
  { key: 'gr3', salon: 'grace', name: 'Бекзат Ильясов', role: 'Парикмахер', categories: ['hair'], experience_years: 2, rating: 4.6, reviews_count: 12, bio: 'Молодой мастер, быстрые стрижки и укладки.', services: ['hair_cut', 'hair_style'], working_days: WE, working_hours: { start: '10:00', end: '20:00' } },

  // Mono Nails & Lashes — 2
  { key: 'mono1', salon: 'mono', name: 'Аружан Тажибаева', role: 'Мастер маникюра', categories: ['nails'], experience_years: 3, rating: 4.6, reviews_count: 22, bio: 'Минималистичный дизайн, френч и втирки.', services: ['nails_gel', 'nails_design', 'nails_basic'], working_days: ALL, working_hours: { start: '10:00', end: '20:00' } },
  { key: 'mono2', salon: 'mono', name: 'Юлия Ан', role: 'Лэшмейкер', categories: ['brows'], experience_years: 4, rating: 4.7, reviews_count: 19, bio: 'Наращивание ресниц и ламинирование.', services: ['lash_ext', 'lash_lami', 'brows_shape'], working_days: [1, 2, 4, 5, 6], working_hours: { start: '11:00', end: '20:00' } },

  // Saule Beauty — 3
  { key: 'sau1', salon: 'saule', name: 'Салтанат Ермекова', role: 'Парикмахер', categories: ['hair'], experience_years: 9, rating: 4.5, reviews_count: 28, bio: 'Стрижки и окрашивание, укладки на выпускные.', services: ['hair_cut', 'hair_color', 'hair_style'], working_days: WD, working_hours: { start: '09:00', end: '18:00' } },
  { key: 'sau2', salon: 'saule', name: 'Лаура Бекмуханова', role: 'Мастер маникюра', categories: ['nails'], experience_years: 4, rating: 4.6, reviews_count: 21, bio: 'Гель-лак и педикюр, аккуратная работа с кутикулой.', services: ['nails_gel', 'nails_pedi', 'nails_basic'], working_days: [2, 3, 4, 5, 6], working_hours: { start: '10:00', end: '19:00' } },
  { key: 'sau3', salon: 'saule', name: 'Райхан Абдыкалыкова', role: 'Мастер шугаринга', categories: ['epilation'], experience_years: 5, rating: 4.5, reviews_count: 18, bio: 'Шугаринг всех зон, щадящая техника.', services: ['epil_legs_low', 'epil_legs_full', 'epil_bikini'], working_days: [1, 3, 5, 6], working_hours: { start: '10:00', end: '18:00' } },

  // Orchid Atelier — 4
  { key: 'orc1', salon: 'orchid', name: 'Виктория Цой', role: 'Арт-директор, колорист', categories: ['hair'], experience_years: 13, rating: 5.0, reviews_count: 77, bio: 'Свадебные образы под ключ: окрашивание, уход и причёска к торжеству.', services: ['hair_color', 'hair_balayage', 'hair_evening', 'hair_care'], working_days: TS, working_hours: { start: '10:00', end: '20:00' } },
  { key: 'orc2', salon: 'orchid', name: 'Томирис Алиева', role: 'Визажист', categories: ['makeup'], experience_years: 7, rating: 4.9, reviews_count: 54, bio: 'Свадебный и вечерний макияж, работает со съёмочными командами.', services: ['makeup_day', 'makeup_evening', 'makeup_wedding'], working_days: WE, working_hours: { start: '08:00', end: '18:00' } },
  { key: 'orc3', salon: 'orchid', name: 'Анна Хегай', role: 'Косметолог', categories: ['face'], experience_years: 9, rating: 4.8, reviews_count: 33, bio: 'Подготовка кожи к событию: чистка, пилинг и массаж за 3–5 дней до торжества.', services: ['face_clean', 'face_peel', 'face_massage'], working_days: WD, working_hours: { start: '10:00', end: '19:00' } },
  { key: 'orc4', salon: 'orchid', name: 'Арайлым Нуртаева', role: 'Стилист-парикмахер', categories: ['hair'], experience_years: 5, rating: 4.8, reviews_count: 29, bio: 'Женские стрижки и вечерние причёски.', services: ['hair_cut', 'hair_style', 'hair_evening'], working_days: MIX, working_hours: { start: '11:00', end: '21:00' } },

  // Fade District — 2
  { key: 'fade1', salon: 'fade', name: 'Нурсултан Жаксылыков', role: 'Барбер', categories: ['barber'], experience_years: 4, rating: 4.7, reviews_count: 63, bio: 'Фейды любой сложности за 40 минут.', services: ['barber_cut', 'barber_combo', 'barber_kids'], working_days: [1, 2, 3, 4, 5, 6], working_hours: { start: '10:00', end: '21:00' } },
  { key: 'fade2', salon: 'fade', name: 'Алихан Серикбаев', role: 'Барбер', categories: ['barber'], experience_years: 2, rating: 4.6, reviews_count: 35, bio: 'Стрижки и оформление бороды, работает до позднего вечера.', services: ['barber_cut', 'barber_beard', 'barber_combo'], working_days: [3, 4, 5, 6, 7], working_hours: { start: '12:00', end: '21:00' } },

  // Частные мастера — 6
  { key: 'p1', salon: null, name: 'Айжан Сейтказы', role: 'Мастер маникюра', categories: ['nails'], experience_years: 6, rating: 4.9, reviews_count: 57, bio: 'Принимаю в домашней студии в Орбите или выезжаю к вам. Стерильно, одноразовые пилки, сухожар.', services: ['nails_gel', 'nails_basic', 'nails_pedi', 'nails_design'], working_days: [1, 2, 3, 4, 5, 6], working_hours: { start: '09:00', end: '20:00' }, home_visit: true, place: { district: 'bostandyk', address: 'мкр. Орбита-3, домашняя студия', lat: 43.2058, lng: 76.8889, price_level: 1 } },
  { key: 'p2', salon: null, name: 'Арман Жумабаев', role: 'Барбер', categories: ['barber'], experience_years: 5, rating: 4.8, reviews_count: 41, bio: 'Частный барбер-кабинет в центре. Один клиент — одно кресло, без очереди.', services: ['barber_cut', 'barber_combo', 'barber_beard'], working_days: TS, working_hours: { start: '11:00', end: '21:00' }, place: { district: 'almaly', address: 'ул. Жибек Жолы, 115, кабинет 4', lat: 43.2606, lng: 76.9298, price_level: 2 } },
  { key: 'p3', salon: null, name: 'Дана Оразова', role: 'Визажист, стилист', categories: ['makeup', 'hair'], experience_years: 8, rating: 5.0, reviews_count: 66, bio: 'Выездные свадебные и вечерние сборы по всему Алматы. Макияж и причёска за один визит.', services: ['makeup_day', 'makeup_evening', 'makeup_wedding', 'hair_evening'], working_days: WE, working_hours: { start: '07:00', end: '19:00' }, home_visit: true, place: { district: 'medeu', address: 'ул. Кунаева, 21 (выезд по городу)', lat: 43.2448, lng: 76.9488, price_level: 3 } },
  { key: 'p4', salon: null, name: 'Камила Ахметова', role: 'Бровист', categories: ['brows'], experience_years: 3, rating: 4.7, reviews_count: 26, bio: 'Брови и ресницы в уютном кабинете в Аксае. Скидка студентам при записи через Genesis.', services: ['brows_shape', 'brows_lami', 'lash_lami'], working_days: [1, 2, 3, 5, 6], working_hours: { start: '10:00', end: '19:00' }, place: { district: 'auezov', address: 'мкр. Аксай-4, 68', lat: 43.2242, lng: 76.8318, price_level: 1 } },
  { key: 'p5', salon: null, name: 'Ольга Ким', role: 'Колорист', categories: ['hair'], experience_years: 10, rating: 4.9, reviews_count: 48, bio: 'Окрашивание на дому у клиента или в арендованном кресле. Работаю с блондом и седыми волосами.', services: ['hair_color', 'hair_balayage', 'hair_cut', 'hair_care'], working_days: [2, 3, 4, 6, 7], working_hours: { start: '10:00', end: '19:00' }, home_visit: true, place: { district: 'zhetysu', address: 'ул. Бокейханова, 510', lat: 43.2915, lng: 76.9196, price_level: 2 } },
  { key: 'p6', salon: null, name: 'Динара Есенова', role: 'Косметолог, депиляция', categories: ['epilation', 'face'], experience_years: 7, rating: 4.6, reviews_count: 19, bio: 'Шугаринг и уход за лицом в кабинете в Шаныраке.', services: ['epil_legs_low', 'epil_legs_full', 'epil_bikini', 'face_clean'], working_days: [1, 2, 4, 5, 6], working_hours: { start: '10:00', end: '20:00' }, place: { district: 'alatau', address: 'мкр. Шанырак-1, ул. Коркыт Ата, 30', lat: 43.2719, lng: 76.8214, price_level: 1 } },
];
