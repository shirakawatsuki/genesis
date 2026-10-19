import type { Category, City, District } from '@/types';
import { addDays, todayKey, weekdayOf } from '@/lib/dates';

/** Разбор сообщения на трёх языках: намерение, услуга, дата/время, бюджет, район. Ключи — основы слов. */
export type Intent =
  | 'book' | 'reschedule' | 'cancel' | 'prices' | 'address' | 'hours' | 'photo' | 'event' | 'freeToday'
  | 'greet' | 'thanks' | 'health' | 'human' | 'rude' | 'card' | 'offtopic'
  | 'income' | 'popular' | 'load' | 'empty' | 'hot' | 'remind' | 'review' | 'unknown';

const has = (t: string, list: string[]) => list.some((w) => t.includes(w));

const K = {
  book: ['запис', 'записать', 'хочу на', 'хочу сделать', 'запиши', 'book', 'appointment', 'reserve', 'жазыл', 'жазып', 'тіркел', 'want a ', 'i need'],
  reschedule: ['перенес', 'перенос', 'перенест', 'сдвин', 'ауыстыр', 'кейінге қалдыр', 'reschedule', 'move my', 'change the time', 'другое время'],
  cancel: ['отмен', 'отказ', 'болдырма', 'бас тарт', 'cancel'],
  prices: ['цен', 'стоит', 'стоимость', 'прайс', 'сколько', 'баға', 'қанша', 'неше тұрады', 'price', 'cost', 'how much'],
  address: ['адрес', 'как добраться', 'где находит', 'маршрут', 'мекенжай', 'қалай бар', 'қайда орналас', 'address', 'directions', 'how to get', 'where is'],
  hours: ['часы работы', 'до скольки', 'во сколько открыв', 'режим работы', 'работает ли', 'жұмыс уақыты', 'қашан ашыл', 'opening hours', 'open until', 'hours'],
  photo: ['по фото', 'фото', 'картинк', 'сурет', 'фотосы', 'photo', 'picture', 'image'],
  event: ['той', 'свадьб', 'выпускн', 'юбилей', 'корпоратив', 'праздник', 'үйлену', 'қыз ұзату', 'мереке', 'wedding', 'party', 'prom', 'event', 'celebration'],
  freeToday: ['свободн', 'есть окн', 'окно сегодня', 'бос уақыт', 'бос орын', 'free', 'available', 'any slots', 'openings'],
  greet: ['привет', 'здравствуй', 'добрый день', 'добрый вечер', 'доброе утро', 'сәлем', 'сәлеметсіз', 'қайырлы', 'hello', 'hi ', 'hey', 'good morning', 'good evening'],
  thanks: ['спасибо', 'благодар', 'рахмет', 'thank', 'thanks'],
  health: ['аллерг', 'высып', 'противопоказ', 'беремен', 'кормлю груд', 'воспален', 'раздражен', 'зуд', 'болит', 'аллергия', 'бөртпе', 'жүкті', 'қышу', 'allerg', 'rash', 'pregnan', 'contraindic', 'irritat', 'itch', 'infection'],
  human: ['живой', 'человек', 'оператор', 'администратор', 'менеджер', 'позвонить', 'телефон салона', 'связаться', 'адаммен', 'оператормен', 'байланыс', 'human', 'real person', 'operator', 'call the salon', 'contact the salon', 'phone number'],
  rude: ['дура', 'дурак', 'идиот', 'тупой', 'тупая', 'бесполезн', 'заткнись', 'ақымақ', 'stupid', 'idiot', 'useless', 'shut up', 'dumb'],
  offtopic: ['погод', 'курс доллар', 'новост', 'футбол', 'анекдот', 'политик', 'рецепт', 'код ', 'програм', 'ауа райы', 'жаңалық', 'weather', 'news', 'football', 'joke', 'politic', 'recipe', 'bitcoin', 'crypto'],
  // мастер
  income: ['доход', 'выручк', 'заработ', 'касса', 'деньги', 'табыс', 'кіріс', 'ақша', 'income', 'revenue', 'earn', 'money', 'sales'],
  popular: ['популяр', 'топ ', 'чаще всего', 'востребован', 'танымал', 'popular', 'top service', 'best-selling', 'most booked'],
  load: ['загрузк', 'по дням', 'загружен', 'жүктеме', 'workload', 'busy days', 'by day', 'load'],
  empty: ['пуст', 'свободн', 'окна', 'простой', 'бос уақыт', 'бос орын', 'empty', 'gaps', 'free slots', 'idle'],
  hot: ['горящ', 'скидк', 'акци', 'жеңілдік', 'hot slot', 'last-minute', 'discount', 'promo'],
  remind: ['напомн', 'давно не', 'вернуть клиент', 'еске сал', 'көптен', 'remind', 'lapsed', "haven't visited", 'win back'],
  review: ['отзыв', 'пікір', 'review', 'feedback'],
};

/** Ключевые слова услуг → код шаблона услуги и категория */
const SERVICES: Array<{ keys: string[]; code: string; category: Category; tags?: string[] }> = [
  { keys: ['френч', 'french'], code: 'nails_design', category: 'nails', tags: ['french'] },
  { keys: ['педикюр', 'pedicure'], code: 'nails_pedi', category: 'nails' },
  { keys: ['наращивание ногт', 'нарастить ногт', 'тырнақ ұзарт', 'nail extension'], code: 'nails_ext', category: 'nails' },
  { keys: ['дизайн ногт', 'nail art', 'стразы'], code: 'nails_design', category: 'nails' },
  { keys: ['маникюр', 'ногти', 'ногтей', 'тырнақ', 'manicure', 'nails', 'gel polish', 'гель-лак', 'гель лак'], code: 'nails_gel', category: 'nails' },
  { keys: ['фейд', 'fade', 'мужск', 'барбер', 'barber', "men's haircut", 'ерлер шаш'], code: 'barber_cut', category: 'barber' },
  { keys: ['бород', 'сақал', 'beard'], code: 'barber_beard', category: 'barber' },
  { keys: ['бритьё', 'бритье', 'бритв', 'қырын', 'shave'], code: 'barber_shave', category: 'barber' },
  { keys: ['балаяж', 'airtouch', 'balayage', 'шатуш'], code: 'hair_balayage', category: 'hair' },
  { keys: ['окрашивание волос', 'покрасить волос', 'окрас', 'шаш бояу', 'hair colour', 'hair color', 'dye'], code: 'hair_color', category: 'hair' },
  { keys: ['причёск', 'прическ', 'шаш үлгі', 'updo', 'hairstyle'], code: 'hair_evening', category: 'hair' },
  { keys: ['укладк', 'сәндеу', 'blow-dry', 'blowout', 'styling'], code: 'hair_style', category: 'hair' },
  { keys: ['стрижк', 'подстричь', 'шаш қию', 'шаш алдыр', 'haircut', 'hair cut', 'trim'], code: 'hair_cut', category: 'hair' },
  { keys: ['ламинирование бров', 'ламинирование', 'қас ламина', 'brow lamination'], code: 'brows_lami', category: 'brows' },
  { keys: ['ресниц', 'кірпік', 'lash'], code: 'lash_ext', category: 'brows' },
  { keys: ['бров', 'қас', 'brow'], code: 'brows_shape', category: 'brows' },
  { keys: ['свадебный макияж', 'wedding make', 'үйлену макияж'], code: 'makeup_wedding', category: 'makeup' },
  { keys: ['вечерний макияж', 'smoky', 'кешкі макияж', 'evening make'], code: 'makeup_evening', category: 'makeup' },
  { keys: ['макияж', 'make-up', 'makeup', 'мейкап'], code: 'makeup_day', category: 'makeup' },
  { keys: ['чистк', 'бет тазала', 'facial', 'cleansing', 'акне', 'acne', 'косметолог', 'cosmetolog'], code: 'face_clean', category: 'face' },
  { keys: ['пилинг', 'peel'], code: 'face_peel', category: 'face' },
  { keys: ['массаж лица', 'бет массаж', 'facial massage'], code: 'face_massage', category: 'face' },
  { keys: ['бикини', 'bikini'], code: 'epil_bikini', category: 'epilation' },
  { keys: ['шугаринг', 'эпиляц', 'депиляц', 'воск', 'sugaring', 'waxing', 'epilation', 'hair removal'], code: 'epil_legs_low', category: 'epilation' },
  { keys: ['тату', 'татуир', 'tattoo'], code: 'tattoo_consult', category: 'tattoo' },
  { keys: ['пирсинг', 'прокол', 'piercing', 'пирсинг жаса'], code: 'pierce_lobe', category: 'piercing' },
];

const DISTRICTS: Array<{ id: District; keys: string[] }> = [
  { id: 'almaly', keys: ['алмалин', 'almaly', 'алмалы'] },
  { id: 'bostandyk', keys: ['бостандык', 'бостандық', 'bostandyk'] },
  { id: 'medeu', keys: ['медеу', 'medeu'] },
  { id: 'auezov', keys: ['ауэзов', 'әуезов', 'auezov', 'aksai', 'аксай'] },
  { id: 'zhetysu', keys: ['жетысу', 'жетісу', 'zhetysu'] },
  { id: 'turksib', keys: ['турксиб', 'түрксіб', 'turksib'] },
  { id: 'nauryzbay', keys: ['наурызбай', 'nauryzbay'] },
  { id: 'alatau', keys: ['алатау', 'alatau'] },
  { id: 'esil', keys: ['есиль', 'есіл', 'esil', 'левый берег', 'left bank'] },
  { id: 'saryarka', keys: ['сарыарк', 'saryarka'] },
  { id: 'baikonyr', keys: ['байконыр', 'байқоңыр', 'baikonyr', 'baikonur'] },
  { id: 'nura', keys: ['нура', 'нұра', 'nura'] },
  { id: 'astana_almaty', keys: ['алматинский район', 'алматы ауданы', 'almaty district'] },
];

const WEEKDAYS: Array<{ wd: number; keys: string[] }> = [
  { wd: 1, keys: ['понедельник', 'дүйсенбі', 'monday'] },
  { wd: 2, keys: ['вторник', 'сейсенбі', 'tuesday'] },
  { wd: 3, keys: ['сред', 'сәрсенбі', 'wednesday'] },
  { wd: 4, keys: ['четверг', 'бейсенбі', 'thursday'] },
  { wd: 5, keys: ['пятниц', 'жұма', 'friday'] },
  { wd: 6, keys: ['суббот', 'сенбі', 'saturday'] },
  { wd: 7, keys: ['воскрес', 'жексенбі', 'sunday'] },
];
const MONTHS: Array<[number, string[]]> = [
  [1, ['январ', 'қаңтар', 'jan']], [2, ['феврал', 'ақпан', 'feb']], [3, ['март', 'наурыз', 'mar']], [4, ['апрел', 'сәуір', 'apr']],
  [5, ['мая', 'май', 'мамыр', 'may']], [6, ['июн', 'маусым', 'jun']], [7, ['июл', 'шілде', 'jul']], [8, ['август', 'тамыз', 'aug']],
  [9, ['сентябр', 'қыркүйек', 'sep']], [10, ['октябр', 'қазан', 'oct']], [11, ['ноябр', 'қараша', 'nov']], [12, ['декабр', 'желтоқсан', 'dec']],
];

export interface Parsed {
  intents: Intent[];
  service?: { code: string; category: Category; tags?: string[] };
  date?: string;
  /** минуты от полуночи: окно времени */
  fromMin?: number;
  toMin?: number;
  /** точное время события (той в 17:00) */
  atMin?: number;
  priceMax?: number;
  district?: District;
  city?: City;
}

export function parse(raw: string): Parsed {
  const t = ' ' + raw.toLowerCase().replace(/ё/g, 'е') + ' ';
  const p: Parsed = { intents: [] };
  const push = (i: Intent) => !p.intents.includes(i) && p.intents.push(i);

  // карта, пароли, SMS-коды — никогда не обрабатываем в чате
  if (/\b(?:\d[ -]?){16}\b/.test(t) || has(t, ['cvv', 'cvc', 'пароль', 'код из смс', 'sms code', 'құпиясөз'])) push('card');
  for (const k of ['rude', 'health', 'human', 'reschedule', 'cancel', 'event', 'photo', 'address', 'hours', 'prices', 'income', 'popular', 'load', 'hot', 'remind', 'review'] as const) if (has(t, K[k])) push(k);
  if (has(t, K.freeToday) && !p.intents.includes('empty')) push('freeToday');
  if (has(t, K.empty)) push('empty');
  if (has(t, K.book)) push('book');
  if (has(t, K.greet)) push('greet');
  if (has(t, K.thanks)) push('thanks');

  for (const s of SERVICES) if (has(t, s.keys)) { p.service = { code: s.code, category: s.category, tags: s.tags }; break; }
  if (p.service && !p.intents.some((i) => ['reschedule', 'cancel', 'prices', 'address', 'hours', 'event', 'health'].includes(i))) push('book');
  if (has(t, K.offtopic) && !p.service) push('offtopic');

  for (const d of DISTRICTS) if (has(t, d.keys)) { p.district = d.id; break; }
  if (has(t, ['астан', 'astana'])) p.city = 'astana';
  else if (has(t, ['алматы', 'алма-ат', 'almaty']) && !p.district) p.city = 'almaty';

  // дата
  const today = todayKey();
  if (has(t, ['послезавтра', 'бүрсігүні', 'day after tomorrow'])) p.date = addDays(today, 2);
  else if (has(t, ['завтра', 'ертең', 'tomorrow'])) p.date = addDays(today, 1);
  else if (has(t, ['сегодня', 'бүгін', 'today', 'tonight'])) p.date = today;
  else {
    const wd = WEEKDAYS.find((w) => has(t, w.keys));
    if (wd) {
      const cur = weekdayOf(today);
      p.date = addDays(today, ((wd.wd - cur + 7) % 7) || 7);
    }
    const m = t.match(/(\d{1,2})[\s.]*(?:-?го\s*)?([a-zа-яәғқңөұүһі]{3,})/);
    if (m) {
      const month = MONTHS.find(([, ks]) => ks.some((k) => m[2].startsWith(k)));
      if (month) {
        const y = Number(today.slice(0, 4));
        let d = `${y}-${String(month[0]).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
        if (d < today) d = `${y + 1}${d.slice(4)}`;
        p.date = d;
      }
    }
  }

  // время: «после 18:00», «до 12», «в 17:00», «вечером», «after 6pm», «18:00-ден кейін»
  const hm = (h: string, mm?: string, pm?: string) => {
    let hh = Number(h);
    if (pm && /pm/.test(pm) && hh < 12) hh += 12;
    return hh * 60 + Number(mm ?? 0);
  };
  const after = t.match(/(?:после|позже|не раньше|after|from)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/) ?? t.match(/(\d{1,2})(?::(\d{2}))?\s*-?(?:ден|тен|нан|нен|дан|тан)\s*(?:кейін|бастап)/);
  if (after) p.fromMin = hm(after[1], after[2], after[3]);
  const before = t.match(/(?:до|раньше|не позже|before|by|until)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?!\s*\d{3})/) ?? t.match(/(\d{1,2})(?::(\d{2}))?\s*-?(?:ге|ке|қа|ға)\s*дейін/);
  if (before && Number(before[1]) <= 23 && !/до\s*\d{1,2}\s*\d{3}/.test(t)) p.toMin = hm(before[1], before[2], before[3]);
  const exact = t.match(/(?:в|на|at|сағат)\s*(\d{1,2}):(\d{2})/) ?? t.match(/\b(\d{1,2}):(\d{2})\b/);
  if (exact && !after && !before) p.atMin = hm(exact[1], exact[2]);
  if (p.fromMin === undefined && p.toMin === undefined && p.atMin === undefined) {
    if (has(t, ['вечер', 'кешке', 'кешкі', 'evening', 'after work', 'после работы'])) p.fromMin = 17 * 60;
    else if (has(t, ['утр', 'таңертең', 'morning'])) p.toMin = 12 * 60;
    else if (has(t, ['днем', 'днём', 'түсте', 'afternoon'])) { p.fromMin = 12 * 60; p.toMin = 17 * 60; }
  }

  // бюджет: «до 10 000 ₸», «до 10000», «under 10,000», «10 000 ₸-ге дейін»
  const price = t.match(/(?:до|не дороже|максимум|under|up to|max|below)\s*(\d{1,3}(?:[\s,.]\d{3})+|\d{4,6})\s*(?:₸|тг|тенге|kzt)?/) ?? t.match(/(\d{1,3}(?:[\s,.]\d{3})+|\d{4,6})\s*(?:₸|тг|тенге|kzt)?\s*-?(?:ге|ке|қа|ға)\s*дейін/);
  if (price) p.priceMax = Number(price[1].replace(/[\s,.]/g, ''));
  if (p.priceMax && p.toMin !== undefined && p.toMin > 24 * 60) p.toMin = undefined;

  if (!p.intents.length) push('unknown');
  return p;
}
