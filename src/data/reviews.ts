import type { Category, Review } from '@/types';
import { uuid } from './ids';
import { SALONS_SEED } from './salons';
import { MASTERS } from './masters';
import { seeded, pick } from '@/lib/rand';
import { addDays, todayKey, toIso } from '@/lib/dates';

/** Все отзывы и авторы вымышленные. */

const AUTHORS_F = ['Гульмира А.', 'Айгерим Н.', 'Елена С.', 'Асем Т.', 'Мария П.', 'Жансая О.', 'Алия М.', 'Карина Х.', 'Сауле И.', 'Татьяна В.', 'Аида Р.', 'Индира Ж.', 'Ксения Л.', 'Меруерт С.', 'Дильназ А.', 'Зарина Б.'];
const AUTHORS_M = ['Данияр К.', 'Нурлан Б.', 'Ержан Д.', 'Бауыржан Е.', 'Арсен К.', 'Максим Р.', 'Әли Ж.', 'Руслан Т.'];

const SALON_TEXTS: Array<[number, string]> = [
  [5, 'Чисто, уютно, администратор сразу предложила чай. Записалась через Genesis за пять минут — без звонков.'],
  [5, 'Пришла по свободному окну «сегодня» — и не пожалела. Мастер не торопилась и всё объяснила.'],
  [4, 'Немного задержали начало, минут на десять, но результатом довольна.'],
  [5, 'Удобно, что напоминание пришло за день и за пару часов — иначе точно забыла бы.'],
  [5, 'Цены соответствуют качеству. Теперь хожу только сюда.'],
  [5, 'Понравилось, что депозит берут только за сложные услуги, остальное оплатила на месте через Kaspi.'],
  [4, 'Хорошее место, но парковку вечером найти сложно.'],
  [5, 'Перенесла запись прямо в приложении за час до визита — никаких проблем.'],
  [3, 'Сама услуга хорошая, но в зале было шумно. Возможно, просто неудачный день.'],
];

const MASTER_TEXTS: Record<Category, Array<[number, string]>> = {
  hair: [[5, 'Сделала именно тот оттенок, который я показала на фото.'], [5, 'Стрижка держит форму уже месяц, укладываю за пять минут.'], [5, 'Блонд без желтизны, волосы мягкие даже после осветления.'], [4, 'Результат отличный, но процедура заняла дольше, чем было указано.']],
  barber: [[5, 'Лучший фейд в городе, переходы идеальные.'], [5, 'Хожу уже год — всегда день в день есть окно.'], [5, 'Борода наконец-то выглядит аккуратно.'], [4, 'Хорошо, но в следующий раз попрошу покороче по бокам.']],
  nails: [[5, 'Покрытие носится три недели без единого скола.'], [5, 'Очень аккуратно с кутикулой, ни одного пореза.'], [5, 'Дизайн сделали по картинке из Pinterest один в один.'], [4, 'Красиво, но форму пришлось немного переделывать.']],
  brows: [[5, 'Брови естественные, как свои, только лучше.'], [5, 'Ламинирование ресниц держится больше месяца.'], [5, 'Наконец-то форма бровей подходит к моему лицу.'], [4, 'Хорошо, но окрашивание вышло чуть темнее, чем хотелось.']],
  makeup: [[5, 'Макияж продержался всю свадьбу — до утра.'], [5, 'Образ лёгкий, на фото выглядела идеально.'], [5, 'Приехала домой к семи утра, всё успели без спешки.']],
  face: [[5, 'Кожа после чистки реально другая, без покраснений.'], [5, 'Массаж — час чистого удовольствия, лицо подтянулось.'], [5, 'Подобрали домашний уход, высыпания ушли за месяц.']],
  epilation: [[5, 'Почти не больно, мастер всё время разговаривала и отвлекала.'], [5, 'Гладкость держится почти месяц.'], [4, 'Аккуратно и быстро, кабинет очень чистый.']],
};

function build(): Review[] {
  const today = todayKey();
  const out: Review[] = [];
  let n = 0;
  for (const s of SALONS_SEED) {
    const rnd = seeded('rev-salon-' + s.id);
    const count = 4 + Math.floor(rnd() * 3);
    const used = new Set<number>();
    for (let i = 0; i < count; i++) {
      let k = Math.floor(rnd() * SALON_TEXTS.length);
      while (used.has(k)) k = (k + 1) % SALON_TEXTS.length;
      used.add(k);
      const [rating, text] = SALON_TEXTS[k];
      const male = s.categories.includes('barber');
      out.push({
        id: uuid('d', ++n),
        target_type: 'salon',
        target_id: s.id,
        author: pick(rnd, male ? AUTHORS_M : AUTHORS_F),
        rating,
        text,
        created_at: toIso(addDays(today, -(2 + i * 9 + Math.floor(rnd() * 6))), 600 + Math.floor(rnd() * 600)),
        service_name: null,
      });
    }
  }
  for (const m of MASTERS) {
    const rnd = seeded('rev-master-' + m.id);
    const texts = MASTER_TEXTS[m.categories[0]];
    const count = 2 + Math.floor(rnd() * 3);
    const start = Math.floor(rnd() * texts.length);
    for (let i = 0; i < Math.min(count, texts.length); i++) {
      const [rating, text] = texts[(start + i) % texts.length];
      const male = m.categories[0] === 'barber';
      out.push({
        id: uuid('d', ++n),
        target_type: 'master',
        target_id: m.id,
        author: pick(rnd, male ? AUTHORS_M : AUTHORS_F),
        rating,
        text,
        created_at: toIso(addDays(today, -(1 + i * 11 + Math.floor(rnd() * 8))), 600 + Math.floor(rnd() * 600)),
        service_name: null,
      });
    }
  }
  return out.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export const REVIEWS: Review[] = build();
