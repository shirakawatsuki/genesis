import type { Category } from '@/types';

/** Справочник типовых услуг. Цена — базовая для салона среднего уровня (price_level = 2). */
export interface ServiceTemplate {
  code: string;
  category: Category;
  name: string;
  description: string;
  duration_min: number;
  price: number;
  price_unit?: 'service' | 'hour';
  /** код услуги-консультации, если сначала нужна консультация */
  consultation?: string;
  min_age?: number;
  minor_with_parent?: boolean;
}

export const SERVICE_TEMPLATES: ServiceTemplate[] = [
  { code: 'hair_cut', category: 'hair', name: 'Женская стрижка', description: 'Консультация, мытьё, стрижка и укладка феном.', duration_min: 60, price: 7000 },
  { code: 'hair_color', category: 'hair', name: 'Окрашивание в один тон', description: 'Окрашивание корней или по всей длине с тонированием и уходом.', duration_min: 120, price: 16000 },
  { code: 'hair_balayage', category: 'hair', name: 'Сложное окрашивание / балаяж', description: 'Техники балаяж, шатуш, airtouch. Подбор оттенка с колористом.', duration_min: 210, price: 34000 },
  { code: 'hair_style', category: 'hair', name: 'Укладка', description: 'Укладка на брашинг, локоны или голливудская волна.', duration_min: 45, price: 6000 },
  { code: 'hair_care', category: 'hair', name: 'Восстанавливающий уход', description: 'Глубокое восстановление и блеск, подходит после осветления.', duration_min: 60, price: 12000 },
  { code: 'hair_evening', category: 'hair', name: 'Вечерняя причёска', description: 'Собранная причёска для торжества с фиксацией на весь вечер.', duration_min: 90, price: 18000 },

  { code: 'barber_cut', category: 'barber', name: 'Мужская стрижка', description: 'Стрижка машинкой и ножницами, мытьё головы, укладка.', duration_min: 45, price: 5000 },
  { code: 'barber_combo', category: 'barber', name: 'Стрижка + борода', description: 'Комплекс: стрижка и оформление бороды с горячим полотенцем.', duration_min: 75, price: 8000 },
  { code: 'barber_beard', category: 'barber', name: 'Оформление бороды', description: 'Моделирование формы, контур опасной бритвой.', duration_min: 30, price: 4000 },
  { code: 'barber_kids', category: 'barber', name: 'Детская стрижка', description: 'Для мальчиков до 12 лет.', duration_min: 30, price: 3500 },
  { code: 'barber_shave', category: 'barber', name: 'Королевское бритьё', description: 'Бритьё опасной бритвой с распариванием и уходом.', duration_min: 45, price: 6000 },

  { code: 'nails_gel', category: 'nails', name: 'Маникюр с покрытием гель-лак', description: 'Комбинированный маникюр, выравнивание, покрытие в один тон.', duration_min: 90, price: 8000 },
  { code: 'nails_basic', category: 'nails', name: 'Маникюр без покрытия', description: 'Аппаратная или комбинированная обработка, масло для кутикулы.', duration_min: 45, price: 4500 },
  { code: 'nails_pedi', category: 'nails', name: 'Педикюр аппаратный', description: 'Обработка стоп и пальцев, покрытие по желанию.', duration_min: 90, price: 10000 },
  { code: 'nails_ext', category: 'nails', name: 'Наращивание ногтей', description: 'Наращивание на формы, любая длина и форма.', duration_min: 150, price: 15000 },
  { code: 'nails_design', category: 'nails', name: 'Маникюр с дизайном', description: 'Гель-лак и дизайн на все ногти: френч, втирка, рисунок.', duration_min: 120, price: 11000 },

  { code: 'brows_shape', category: 'brows', name: 'Коррекция и окрашивание бровей', description: 'Архитектура формы, окрашивание краской или хной.', duration_min: 45, price: 5000 },
  { code: 'brows_lami', category: 'brows', name: 'Ламинирование бровей', description: 'Долговременная укладка с окрашиванием и уходом.', duration_min: 60, price: 8000 },
  { code: 'lash_lami', category: 'brows', name: 'Ламинирование ресниц', description: 'Изгиб, окрашивание и питание ресниц.', duration_min: 60, price: 9000 },
  { code: 'lash_ext', category: 'brows', name: 'Наращивание ресниц 2D', description: 'Объёмное наращивание, держится 3–4 недели.', duration_min: 120, price: 14000 },

  { code: 'makeup_day', category: 'makeup', name: 'Дневной макияж', description: 'Лёгкий естественный образ на каждый день.', duration_min: 60, price: 10000 },
  { code: 'makeup_evening', category: 'makeup', name: 'Вечерний макияж', description: 'Стойкий макияж для мероприятия, ресницы в подарок.', duration_min: 75, price: 15000 },
  { code: 'makeup_wedding', category: 'makeup', name: 'Свадебный макияж', description: 'Пробный образ обсуждается заранее, стойкость 12+ часов.', duration_min: 120, price: 28000 },

  { code: 'face_clean', category: 'face', name: 'Комбинированная чистка лица', description: 'Ультразвук и мануальная чистка, успокаивающая маска.', duration_min: 75, price: 14000 },
  { code: 'face_massage', category: 'face', name: 'Уходовый массаж лица', description: 'Лимфодренажный и скульптурирующий массаж.', duration_min: 50, price: 11000 },
  { code: 'face_peel', category: 'face', name: 'Пилинг', description: 'Подбор кислот под тип кожи, курс от 3 процедур.', duration_min: 45, price: 12000 },

  { code: 'epil_legs_low', category: 'epilation', name: 'Шугаринг голеней', description: 'Сахарная депиляция, гладкость до 3 недель.', duration_min: 30, price: 5000 },
  { code: 'epil_legs_full', category: 'epilation', name: 'Шугаринг ног полностью', description: 'Сахарная депиляция ног полностью.', duration_min: 60, price: 9000 },
  { code: 'epil_arm', category: 'epilation', name: 'Восковая эпиляция подмышек', description: 'Тёплый воск, успокаивающий лосьон.', duration_min: 20, price: 3000 },
  { code: 'epil_bikini', category: 'epilation', name: 'Шугаринг бикини', description: 'Классическое или глубокое бикини.', duration_min: 45, price: 8000 },

  { code: 'tattoo_consult', category: 'tattoo', name: 'Консультация и эскиз', description: 'Обсуждаем идею, размер и место, мастер готовит эскиз и оценивает число сеансов. Стоимость засчитывается в первый сеанс.', duration_min: 45, price: 5000, min_age: 18 },
  { code: 'tattoo_mini', category: 'tattoo', name: 'Мини-тату (до 5 см)', description: 'Небольшая работа за один визит: надпись, символ, тонкая линия.', duration_min: 60, price: 25000, min_age: 18 },
  { code: 'tattoo_session', category: 'tattoo', name: 'Тату-сеанс', description: 'Крупная работа по готовому эскизу. Цена за час, сеанс от 3 часов. Сначала — консультация.', duration_min: 180, price: 22000, price_unit: 'hour', consultation: 'tattoo_consult', min_age: 18 },
  { code: 'tattoo_coverup', category: 'tattoo', name: 'Перекрытие старой тату', description: 'Новая работа поверх старой. Цена за час. Возможность перекрытия мастер оценивает на консультации.', duration_min: 240, price: 25000, price_unit: 'hour', consultation: 'tattoo_consult', min_age: 18 },
  { code: 'tattoo_fix', category: 'tattoo', name: 'Коррекция тату', description: 'Обновление цвета и линий после заживления или старой работы.', duration_min: 60, price: 15000, min_age: 18 },

  { code: 'pierce_lobe', category: 'piercing', name: 'Прокол мочки уха', description: 'Стерильная игла, титановое украшение входит в стоимость.', duration_min: 20, price: 6000, min_age: 18, minor_with_parent: true },
  { code: 'pierce_cartilage', category: 'piercing', name: 'Прокол хряща (хеликс, трагус)', description: 'Прокол иглой, имплант-титан, памятка по уходу.', duration_min: 30, price: 9000, min_age: 18, minor_with_parent: true },
  { code: 'pierce_nose', category: 'piercing', name: 'Прокол носа', description: 'Крыло носа или септум, украшение из титана.', duration_min: 30, price: 9000, min_age: 18, minor_with_parent: true },
  { code: 'pierce_navel', category: 'piercing', name: 'Прокол пупка', description: 'Анатомическая оценка, прокол и украшение-банан из титана.', duration_min: 30, price: 11000, min_age: 18, minor_with_parent: true },
  { code: 'pierce_swap', category: 'piercing', name: 'Замена украшения', description: 'Подбор и замена украшения после заживления.', duration_min: 15, price: 3000, min_age: 18, minor_with_parent: true },
];

export const TEMPLATE_BY_CODE = Object.fromEntries(SERVICE_TEMPLATES.map((t) => [t.code, t])) as Record<string, ServiceTemplate>;
