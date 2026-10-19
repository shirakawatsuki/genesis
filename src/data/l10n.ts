import type { LocalizedText } from '@/types';
import TEXTS from './l10n.texts.json';

/**
 * Переводы коротких строк данных (роли мастеров, подписи фото, удобства салонов).
 * Ключ — русский вариант, как он записан в моках. Бэкенд будет хранить такие поля сразу как { ru, kk, en }.
 */
const T = (ru: string, kk: string, en: string): LocalizedText => ({ ru, kk, en });

export const ROLES: Record<string, LocalizedText> = Object.fromEntries(
  [
    T('Арт-директор, колорист', 'Арт-директор, колорист', 'Art director, colourist'),
    T('Барбер', 'Барбер', 'Barber'),
    T('Бровист', 'Қас шебері', 'Brow artist'),
    T('Бровист, лэшмейкер', 'Қас және кірпік шебері', 'Brow & lash artist'),
    T('Визажист', 'Визажист', 'Make-up artist'),
    T('Визажист, стилист', 'Визажист, стилист', 'Make-up artist, stylist'),
    T('Колорист', 'Колорист', 'Colourist'),
    T('Косметолог', 'Косметолог', 'Cosmetologist'),
    T('Косметолог, депиляция', 'Косметолог, депиляция', 'Cosmetologist, hair removal'),
    T('Косметолог-эстетист', 'Косметолог-эстетист', 'Aesthetic cosmetologist'),
    T('Лэшмейкер', 'Кірпік шебері', 'Lash artist'),
    T('Лэшмейкер, визажист', 'Кірпік шебері, визажист', 'Lash artist, make-up artist'),
    T('Мастер депиляции', 'Депиляция шебері', 'Hair removal specialist'),
    T('Мастер маникюра', 'Маникюр шебері', 'Nail technician'),
    T('Мастер экстрим-маникюра', 'Экстрим-маникюр шебері', 'Extreme nail artist'),
    T('Нейл-арт мастер', 'Нейл-арт шебері', 'Nail art specialist'),
    T('Мастер педикюра', 'Педикюр шебері', 'Pedicure specialist'),
    T('Мастер шугаринга', 'Шугаринг шебері', 'Sugaring specialist'),
    T('Парикмахер', 'Шаштараз', 'Hairdresser'),
    T('Парикмахер-универсал', 'Әмбебап шаштараз', 'All-round hairdresser'),
    T('Пирсинг-мастер', 'Пирсинг шебері', 'Piercer'),
    T('Старший барбер', 'Аға барбер', 'Senior barber'),
    T('Стилист по причёскам', 'Шаш үлгісі стилисті', 'Hair stylist (updos)'),
    T('Стилист-парикмахер', 'Стилист-шаштараз', 'Hair stylist'),
    T('Тату-мастер', 'Тату шебері', 'Tattoo artist'),
    T('Тату-мастер, реализм', 'Тату шебері, реализм', 'Tattoo artist, realism'),
  ].map((x) => [x.ru, x]),
);

export const CAPTIONS: Record<string, LocalizedText> = Object.fromEntries(
  [
    // фото салонов
    T('Бар', 'Бар', 'Bar'),
    T('Бровная зона', 'Қас аймағы', 'Brow zone'),
    T('Вход', 'Кіреберіс', 'Entrance'),
    T('Зал', 'Зал', 'Main hall'),
    T('Зеркальная зона', 'Айна аймағы', 'Mirror zone'),
    T('Зона ожидания', 'Күту аймағы', 'Waiting area'),
    T('Кабинет косметолога', 'Косметолог кабинеті', 'Treatment room'),
    T('Кабинет ухода', 'Күтім кабинеті', 'Care room'),
    T('Кабинет', 'Кабинет', 'Room'),
    T('Колор-бар', 'Колор-бар', 'Colour bar'),
    T('Кресла', 'Креслолар', 'Chairs'),
    T('Кресло', 'Кресло', 'Chair'),
    T('Маникюрная', 'Маникюр бөлмесі', 'Nail room'),
    T('Мойки', 'Жуғыштар', 'Wash stations'),
    T('Палитра', 'Палитра', 'Palette'),
    T('Стена дизайнов', 'Дизайн қабырғасы', 'Design wall'),
    T('Витрина страз', 'Тастар витринасы', 'Rhinestone display'),
    T('Рабочее место', 'Жұмыс орны', 'Workstation'),
    T('Релакс-зона', 'Демалыс аймағы', 'Relax zone'),
    T('Ресепшн', 'Ресепшн', 'Reception'),
    T('Свадебная комната', 'Үйлену бөлмесі', 'Bridal room'),
    T('Стена эскизов', 'Эскиз қабырғасы', 'Sketch wall'),
    T('Столы мастеров', 'Шеберлер үстелдері', 'Workstations'),
    T('Студия', 'Студия', 'Studio'),
    T('Флеш-стена', 'Флеш-қабырға', 'Flash wall'),
    T('Эскизы', 'Эскиздер', 'Sketches'),
    // портфолио
    T('Андеркат', 'Андеркат', 'Undercut'),
    T('Балаяж', 'Балаяж', 'Balayage'),
    T('Борода', 'Сақал', 'Beard'),
    T('Вечерний', 'Кешкі', 'Evening'),
    T('Воск', 'Балауыз', 'Wax'),
    T('Втирка', 'Втирка', 'Chrome powder'),
    T('Гладкость', 'Тегістік', 'Smooth skin'),
    T('Дизайн', 'Дизайн', 'Nail art'),
    T('Дневной', 'Күндізгі', 'Day look'),
    T('До/после', 'Дейін/кейін', 'Before/after'),
    T('Изгиб', 'Иілім', 'Curl'),
    T('Каре', 'Каре', 'Bob'),
    T('Классика', 'Классика', 'Classic'),
    T('Красный', 'Қызыл', 'Red'),
    T('Кроп', 'Кроп', 'Crop'),
    T('Ламинирование', 'Ламинация', 'Lamination'),
    T('Локоны', 'Бұйра', 'Curls'),
    T('Массаж', 'Массаж', 'Massage'),
    T('Миндаль', 'Бадам', 'Almond'),
    T('Мокрый эффект', 'Ылғал әсері', 'Wet look'),
    T('Мочка', 'Құлақ сырғалығы', 'Lobe'),
    T('Нос', 'Мұрын', 'Nose'),
    T('Нюд', 'Нюд', 'Nude'),
    T('Пикси', 'Пикси', 'Pixie'),
    T('Пилинг', 'Пилинг', 'Peel'),
    T('Пупок', 'Кіндік', 'Navel'),
    T('Пушистые брови', 'Үлпілдек қас', 'Fluffy brows'),
    T('Результат', 'Нәтиже', 'Result'),
    T('Ресницы 2D', '2D кірпік', '2D lashes'),
    T('Свадебный', 'Үйлену', 'Bridal'),
    T('Сияние', 'Жарқырау', 'Glow'),
    T('Съёмка', 'Түсірілім', 'Photo shoot'),
    T('Текстура', 'Текстура', 'Texture'),
    T('Трагус', 'Трагус', 'Tragus'),
    T('Украшения', 'Әшекейлер', 'Jewellery'),
    T('Уход', 'Күтім', 'Care'),
    T('Фейд', 'Фейд', 'Fade'),
    T('Френч', 'Френч', 'French'),
    T('Хеликс', 'Хеликс', 'Helix'),
    T('Хна', 'Хна', 'Henna'),
    T('Холодный блонд', 'Суық блонд', 'Cool blonde'),
    T('Чистка', 'Тазалау', 'Facial cleanse'),
    T('Шоколад', 'Шоколад', 'Chocolate'),
    T('Шугаринг', 'Шугаринг', 'Sugaring'),
    T('Smoky', 'Smoky', 'Smoky'),
  ].map((x) => [x.ru, x]),
);

export const AMENITIES: Record<string, LocalizedText> = Object.fromEntries(
  [
    T('PlayStation', 'PlayStation', 'PlayStation'),
    T('Wi‑Fi', 'Wi‑Fi', 'Wi‑Fi'),
    T('Автоклав', 'Автоклав', 'Autoclave'),
    T('Детский уголок', 'Балалар бұрышы', 'Kids corner'),
    T('Кофе', 'Кофе', 'Coffee'),
    T('Оплата Kaspi', 'Kaspi арқылы төлем', 'Kaspi payments'),
    T('Паркинг', 'Паркинг', 'Underground parking'),
    T('Парковка', 'Тұрақ', 'Parking'),
    T('Чай', 'Шай', 'Tea'),
    T('Шампанское', 'Шампан', 'Champagne'),
  ].map((x) => [x.ru, x]),
);

/** Найти перевод; отсутствие — ошибка сборки моков, а не тихий русский текст в английском интерфейсе */
export function tr(map: Record<string, LocalizedText>, ru: string, what: string): LocalizedText {
  if (!ru) return { ru: '', kk: '', en: '' };
  const v = map[ru];
  if (!v) throw new Error(`[l10n] нет перевода для ${what}: «${ru}»`);
  return v;
}

/** Длинные тексты из моков (описания мастеров и салонов, отзывы): перевод из l10n.texts.json, иначе — русский */
export function text(ru: string): LocalizedText {
  const v = (TEXTS as Record<string, { kk: string; en: string }>)[ru];
  if (!v && import.meta.env?.DEV) console.warn(`[l10n] нет перевода текста: «${ru.slice(0, 40)}…»`);
  return { ru, kk: v?.kk ?? ru, en: v?.en ?? ru };
}
