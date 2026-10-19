import type { Category, LocalizedText } from '@/types';

/** Справочник типовых услуг. Цена — базовая для салона среднего уровня (price_level = 2). */
export interface ServiceTemplate {
  code: string;
  category: Category;
  name: LocalizedText;
  description: LocalizedText;
  duration_min: number;
  price: number;
  price_unit?: 'service' | 'hour';
  /** код услуги-консультации, если сначала нужна консультация */
  consultation?: string;
  min_age?: number;
  minor_with_parent?: boolean;
}

const L = (ru: string, kk: string, en: string): LocalizedText => ({ ru, kk, en });

export const SERVICE_TEMPLATES: ServiceTemplate[] = [
  // ---------- Волосы ----------
  { code: 'hair_cut', category: 'hair', duration_min: 60, price: 7000,
    name: L('Женская стрижка', 'Әйелдер шаш қиюы', "Women's haircut"),
    description: L('Консультация, мытьё, стрижка и укладка феном.', 'Кеңес, жуу, қию және фенмен сәндеу.', 'Consultation, wash, cut and blow-dry.') },
  { code: 'hair_color', category: 'hair', duration_min: 120, price: 16000,
    name: L('Окрашивание в один тон', 'Бір реңкке бояу', 'Single-colour dye'),
    description: L('Окрашивание корней или по всей длине с тонированием и уходом.', 'Түбін немесе бүкіл ұзындығын тонировкамен және күтіммен бояу.', 'Roots or full length, with toning and care.') },
  { code: 'hair_balayage', category: 'hair', duration_min: 210, price: 34000,
    name: L('Сложное окрашивание / балаяж', 'Күрделі бояу / балаяж', 'Balayage / complex colour'),
    description: L('Техники балаяж, шатуш, airtouch. Подбор оттенка с колористом.', 'Балаяж, шатуш, airtouch техникалары. Реңкті колористпен таңдау.', 'Balayage, shatush, airtouch. Shade matched with a colourist.') },
  { code: 'hair_style', category: 'hair', duration_min: 45, price: 6000,
    name: L('Укладка', 'Сәндеу', 'Styling'),
    description: L('Укладка на брашинг, локоны или голливудская волна.', 'Брашингпен сәндеу, бұйралар немесе голливуд толқыны.', 'Blow-dry, curls or Hollywood waves.') },
  { code: 'hair_care', category: 'hair', duration_min: 60, price: 12000,
    name: L('Восстанавливающий уход', 'Қалпына келтіретін күтім', 'Repair treatment'),
    description: L('Глубокое восстановление и блеск, подходит после осветления.', 'Терең қалпына келтіру және жылтыр, ағартудан кейін жарайды.', 'Deep repair and shine, good after bleaching.') },
  { code: 'hair_evening', category: 'hair', duration_min: 90, price: 18000,
    name: L('Вечерняя причёска', 'Кешкі шаш үлгісі', 'Evening updo'),
    description: L('Собранная причёска для торжества с фиксацией на весь вечер.', 'Мерекеге арналған, кешке дейін сақталатын жиналған шаш үлгісі.', 'An updo for a special occasion that holds all evening.') },

  // ---------- Барбер ----------
  { code: 'barber_cut', category: 'barber', duration_min: 45, price: 5500,
    name: L('Мужская стрижка', 'Ерлер шаш қиюы', "Men's haircut"),
    description: L('Стрижка машинкой и ножницами, мытьё головы, укладка.', 'Машинкамен және қайшымен қию, бас жуу, сәндеу.', 'Clipper and scissor cut, wash and styling.') },
  { code: 'barber_combo', category: 'barber', duration_min: 75, price: 8000,
    name: L('Стрижка + борода', 'Шаш қию + сақал', 'Haircut + beard'),
    description: L('Комплекс: стрижка и оформление бороды с горячим полотенцем.', 'Кешен: шаш қию және ыстық сүлгімен сақалды пішіндеу.', 'Haircut and beard shaping with a hot towel.') },
  { code: 'barber_beard', category: 'barber', duration_min: 30, price: 4000,
    name: L('Оформление бороды', 'Сақалды пішіндеу', 'Beard trim'),
    description: L('Моделирование формы, контур опасной бритвой.', 'Пішінін модельдеу, ұстарамен контур.', 'Shape design and a straight-razor line-up.') },
  { code: 'barber_kids', category: 'barber', duration_min: 30, price: 3500,
    name: L('Детская стрижка', 'Балалар шаш қиюы', "Kids' haircut"),
    description: L('Для мальчиков до 12 лет.', '12 жасқа дейінгі ұлдарға.', 'For boys under 12.') },
  { code: 'barber_shave', category: 'barber', duration_min: 45, price: 6000,
    name: L('Королевское бритьё', 'Корольдік қырыну', 'Royal shave'),
    description: L('Бритьё опасной бритвой с распариванием и уходом.', 'Буландырып, күтіммен ұстарамен қырыну.', 'Straight-razor shave with hot towels and aftercare.') },

  // ---------- Ногти ----------
  { code: 'nails_gel', category: 'nails', duration_min: 90, price: 9000,
    name: L('Маникюр с покрытием гель-лак', 'Гель-лак жабынымен маникюр', 'Gel polish manicure'),
    description: L('Комбинированный маникюр, выравнивание, покрытие в один тон.', 'Аралас маникюр, тегістеу, бір реңкті жабын.', 'Combined manicure, levelling, single-colour gel.') },
  { code: 'nails_basic', category: 'nails', duration_min: 45, price: 6000,
    name: L('Маникюр без покрытия', 'Жабынсыз маникюр', 'Manicure, no polish'),
    description: L('Аппаратная или комбинированная обработка, масло для кутикулы.', 'Аппараттық немесе аралас өңдеу, кутикула майы.', 'E-file or combined treatment, cuticle oil.') },
  { code: 'nails_pedi', category: 'nails', duration_min: 90, price: 10000,
    name: L('Педикюр аппаратный', 'Аппараттық педикюр', 'E-file pedicure'),
    description: L('Обработка стоп и пальцев, покрытие по желанию.', 'Табан мен саусақтарды өңдеу, қалауыңызша жабын.', 'Feet and toes treatment, polish on request.') },
  { code: 'nails_ext', category: 'nails', duration_min: 150, price: 16000,
    name: L('Наращивание ногтей', 'Тырнақ ұзарту', 'Nail extensions'),
    description: L('Наращивание на формы, любая длина и форма.', 'Формаларға ұзарту, кез келген ұзындық пен пішін.', 'Extensions on forms, any length and shape.') },
  { code: 'nails_design', category: 'nails', duration_min: 120, price: 11000,
    name: L('Маникюр с дизайном', 'Дизайнмен маникюр', 'Manicure with nail art'),
    description: L('Гель-лак и дизайн на все ногти: френч, втирка, рисунок.', 'Гель-лак және барлық тырнаққа дизайн: френч, втирка, сурет.', 'Gel polish with art on all nails: French, chrome, hand-painted.') },

  { code: 'nails_xlong', category: 'nails', duration_min: 180, price: 20000,
    name: L('Наращивание экстра-длинных ногтей', 'Экстра-ұзын тырнақ ұзарту', 'Extra-long nail extensions'),
    description: L('Стилеты и балерина от 4 см: акрил или гель, укрепление арки.', '4 см-ден стилет және балерина: акрил немесе гель, арканы бекіту.', 'Stiletto and ballerina from 4 cm: acrylic or gel, reinforced apex.') },
  { code: 'nails_extreme', category: 'nails', duration_min: 180, price: 18000,
    name: L('Экстрим-дизайн: 3D, стразы, трэш', 'Экстрим-дизайн: 3D, тастар, трэш', 'Extreme art: 3D, rhinestones, trash'),
    description: L('Объёмный декор, цепи, шипы, полная инкрустация — по вашему фото-референсу.', 'Көлемді декор, шынжыр, тікенек, толық инкрустация — сіздің фото-референс бойынша.', '3D décor, chains, spikes, full rhinestone coverage — from your reference photo.') },

  // ---------- Брови и ресницы ----------
  { code: 'brows_shape', category: 'brows', duration_min: 45, price: 6000,
    name: L('Коррекция и окрашивание бровей', 'Қасты түзету және бояу', 'Brow shaping and tint'),
    description: L('Архитектура формы, окрашивание краской или хной.', 'Пішін архитектурасы, бояумен немесе хнамен бояу.', 'Brow mapping, tint or henna.') },
  { code: 'brows_lami', category: 'brows', duration_min: 60, price: 7000,
    name: L('Ламинирование бровей', 'Қасты ламинациялау', 'Brow lamination'),
    description: L('Долговременная укладка с окрашиванием и уходом.', 'Бояу мен күтімі бар ұзақ сәндеу.', 'Long-lasting brow styling with tint and care.') },
  { code: 'lash_lami', category: 'brows', duration_min: 60, price: 9000,
    name: L('Ламинирование ресниц', 'Кірпікті ламинациялау', 'Lash lift'),
    description: L('Изгиб, окрашивание и питание ресниц.', 'Кірпікті иілту, бояу және қоректендіру.', 'Curl, tint and nourishing treatment.') },
  { code: 'lash_ext', category: 'brows', duration_min: 120, price: 14000,
    name: L('Наращивание ресниц 2D', '2D кірпік ұзарту', '2D lash extensions'),
    description: L('Объёмное наращивание, держится 3–4 недели.', 'Көлемді ұзарту, 3–4 апта сақталады.', 'Volume extensions that last 3–4 weeks.') },

  // ---------- Макияж ----------
  { code: 'makeup_day', category: 'makeup', duration_min: 60, price: 10000,
    name: L('Дневной макияж', 'Күндізгі макияж', 'Day make-up'),
    description: L('Лёгкий естественный образ на каждый день.', 'Күнделікті жеңіл табиғи бейне.', 'A light, natural everyday look.') },
  { code: 'makeup_evening', category: 'makeup', duration_min: 75, price: 15000,
    name: L('Вечерний макияж', 'Кешкі макияж', 'Evening make-up'),
    description: L('Стойкий макияж для мероприятия, ресницы в подарок.', 'Іс-шараға арналған төзімді макияж, кірпік сыйлыққа.', 'Long-wear make-up for an event, lashes included.') },
  { code: 'makeup_wedding', category: 'makeup', duration_min: 120, price: 28000,
    name: L('Свадебный макияж', 'Үйлену макияжы', 'Bridal make-up'),
    description: L('Пробный образ обсуждается заранее, стойкость 12+ часов.', 'Сынақ бейне алдын ала талқыланады, 12+ сағат төзімді.', 'Trial look agreed in advance, lasts 12+ hours.') },

  // ---------- Уход за лицом ----------
  { code: 'face_clean', category: 'face', duration_min: 75, price: 14000,
    name: L('Комбинированная чистка лица', 'Бетті аралас тазалау', 'Combination facial'),
    description: L('Ультразвук и мануальная чистка, успокаивающая маска.', 'Ультрадыбыс және қолмен тазалау, тыныштандыратын маска.', 'Ultrasonic and manual cleanse with a soothing mask.') },
  { code: 'face_massage', category: 'face', duration_min: 50, price: 11000,
    name: L('Уходовый массаж лица', 'Бетке күтім массажы', 'Facial massage'),
    description: L('Лимфодренажный и скульптурирующий массаж.', 'Лимфодренаждық және мүсіндейтін массаж.', 'Lymphatic drainage and sculpting massage.') },
  { code: 'face_peel', category: 'face', duration_min: 45, price: 12000,
    name: L('Пилинг', 'Пилинг', 'Chemical peel'),
    description: L('Подбор кислот под тип кожи, курс от 3 процедур.', 'Тері түріне қышқыл таңдау, 3 процедурадан бастап курс.', 'Acids matched to your skin type, course of 3+ sessions.') },

  // ---------- Эпиляция ----------
  { code: 'epil_legs_low', category: 'epilation', duration_min: 30, price: 5000,
    name: L('Шугаринг голеней', 'Сирақ шугарингі', 'Lower legs sugaring'),
    description: L('Сахарная депиляция, гладкость до 3 недель.', 'Қант депиляциясы, 3 аптаға дейін тегіс.', 'Sugar paste hair removal, smooth for up to 3 weeks.') },
  { code: 'epil_legs_full', category: 'epilation', duration_min: 60, price: 9000,
    name: L('Шугаринг ног полностью', 'Аяқты толық шугаринг', 'Full legs sugaring'),
    description: L('Сахарная депиляция ног полностью.', 'Аяқты толық қант депиляциясы.', 'Sugar paste hair removal, full legs.') },
  { code: 'epil_arm', category: 'epilation', duration_min: 20, price: 3000,
    name: L('Восковая эпиляция подмышек', 'Қолтықты балауызбен эпиляциялау', 'Underarm waxing'),
    description: L('Тёплый воск, успокаивающий лосьон.', 'Жылы балауыз, тыныштандыратын лосьон.', 'Warm wax and a soothing lotion.') },
  { code: 'epil_bikini', category: 'epilation', duration_min: 45, price: 8000,
    name: L('Шугаринг бикини', 'Бикини шугарингі', 'Bikini sugaring'),
    description: L('Классическое или глубокое бикини.', 'Классикалық немесе терең бикини.', 'Classic or Brazilian bikini.') },

  // ---------- Тату ----------
  { code: 'tattoo_consult', category: 'tattoo', duration_min: 45, price: 5000, min_age: 18,
    name: L('Консультация и эскиз', 'Кеңес және эскиз', 'Consultation & sketch'),
    description: L('Обсуждаем идею, размер и место, мастер готовит эскиз и оценивает число сеансов. Стоимость засчитывается в первый сеанс.', 'Идеяны, өлшемі мен орнын талқылаймыз, шебер эскиз дайындап, сеанс санын бағалайды. Құны бірінші сеансқа есептеледі.', 'We discuss the idea, size and placement; the artist sketches and estimates the sessions. The fee counts towards the first session.') },
  { code: 'tattoo_mini', category: 'tattoo', duration_min: 60, price: 25000, min_age: 18,
    name: L('Мини-тату (до 5 см)', 'Мини-тату (5 см-ге дейін)', 'Mini tattoo (up to 5 cm)'),
    description: L('Небольшая работа за один визит: надпись, символ, тонкая линия.', 'Бір келгенде жасалатын шағын жұмыс: жазу, символ, жіңішке сызық.', 'A small piece in one visit: lettering, a symbol, a fine line.') },
  { code: 'tattoo_session', category: 'tattoo', duration_min: 180, price: 22000, price_unit: 'hour', consultation: 'tattoo_consult', min_age: 18,
    name: L('Тату-сеанс', 'Тату-сеанс', 'Tattoo session'),
    description: L('Крупная работа по готовому эскизу. Цена за час, сеанс от 3 часов. Сначала — консультация.', 'Дайын эскиз бойынша ірі жұмыс. Бағасы сағатына, сеанс 3 сағаттан. Алдымен — кеңес.', 'A large piece from an approved sketch. Priced per hour, sessions from 3 hours. Consultation first.') },
  { code: 'tattoo_coverup', category: 'tattoo', duration_min: 240, price: 25000, price_unit: 'hour', consultation: 'tattoo_consult', min_age: 18,
    name: L('Перекрытие старой тату', 'Ескі татуды жабу', 'Tattoo cover-up'),
    description: L('Новая работа поверх старой. Цена за час. Возможность перекрытия мастер оценивает на консультации.', 'Ескі жұмыстың үстіне жаңа жұмыс. Бағасы сағатына. Жабу мүмкіндігін шебер кеңесте бағалайды.', 'A new piece over an old one. Priced per hour; the artist confirms it is possible at the consultation.') },
  { code: 'tattoo_fix', category: 'tattoo', duration_min: 60, price: 15000, min_age: 18,
    name: L('Коррекция тату', 'Тату түзету', 'Tattoo touch-up'),
    description: L('Обновление цвета и линий после заживления или старой работы.', 'Жазылғаннан кейін немесе ескі жұмыстың түсі мен сызықтарын жаңарту.', 'Refreshing colour and lines after healing or on an older piece.') },

  // ---------- Пирсинг ----------
  { code: 'pierce_lobe', category: 'piercing', duration_min: 20, price: 6000, min_age: 18, minor_with_parent: true,
    name: L('Прокол мочки уха', 'Құлақ сырғалығын тесу', 'Earlobe piercing'),
    description: L('Стерильная игла, титановое украшение входит в стоимость.', 'Стерильді ине, титан әшекей бағаға кіреді.', 'Sterile needle, titanium jewellery included.') },
  { code: 'pierce_cartilage', category: 'piercing', duration_min: 30, price: 9000, min_age: 18, minor_with_parent: true,
    name: L('Прокол хряща (хеликс, трагус)', 'Шеміршекті тесу (хеликс, трагус)', 'Cartilage piercing (helix, tragus)'),
    description: L('Прокол иглой, имплант-титан, памятка по уходу.', 'Инемен тесу, имплант-титан, күтім жадынамасы.', 'Needle piercing, implant-grade titanium, aftercare guide.') },
  { code: 'pierce_nose', category: 'piercing', duration_min: 30, price: 9000, min_age: 18, minor_with_parent: true,
    name: L('Прокол носа', 'Мұрынды тесу', 'Nose piercing'),
    description: L('Крыло носа или септум, украшение из титана.', 'Мұрын қанаты немесе септум, титан әшекей.', 'Nostril or septum, titanium jewellery.') },
  { code: 'pierce_navel', category: 'piercing', duration_min: 30, price: 11000, min_age: 18, minor_with_parent: true,
    name: L('Прокол пупка', 'Кіндікті тесу', 'Navel piercing'),
    description: L('Анатомическая оценка, прокол и украшение-банан из титана.', 'Анатомиялық бағалау, тесу және титан банан-әшекей.', 'Anatomy check, piercing and a titanium curved barbell.') },
  { code: 'pierce_swap', category: 'piercing', duration_min: 15, price: 3000, min_age: 18, minor_with_parent: true,
    name: L('Замена украшения', 'Әшекейді ауыстыру', 'Jewellery change'),
    description: L('Подбор и замена украшения после заживления.', 'Жазылғаннан кейін әшекейді таңдау және ауыстыру.', 'Choosing and changing jewellery after healing.') },
];

export const TEMPLATE_BY_CODE = Object.fromEntries(SERVICE_TEMPLATES.map((t) => [t.code, t])) as Record<string, ServiceTemplate>;
