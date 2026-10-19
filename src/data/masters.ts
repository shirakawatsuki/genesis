import type { Category, Master, Photo } from '@/types';
import { seedPrepayPolicy } from './prepay';
import { uuid } from './ids';
import { SALON_IDS, SALONS_SEED } from './salons';
import { DISTRICTS } from './districts';
import { CAPTIONS, ROLES, text, tr } from './l10n';
import { MASTER_SEEDS } from './masters.seed';
import { lookTags, nailCaption, nailLooks, nailSpecFor } from './nails';
import { portfolioTags, specFor, STYLE_TAG, tagCaption } from './photoTags';
import { SERVICES, masterIdByKey } from './services';

const AVATAR_GRADIENTS: Array<[string, string]> = [
  ['#3E7BFA', '#7C5CFF'], ['#D98BA6', '#7C5CFF'], ['#4A5D89', '#1E2A47'], ['#2BA6A0', '#3E7BFA'],
  ['#E6A06C', '#C2577A'], ['#6C7FD8', '#33456C'], ['#9A6BFF', '#D98BA6'], ['#33456C', '#2BA6A0'],
];

const PORTFOLIO_CAPTIONS: Record<Category, string[]> = {
  hair: ['Балаяж', 'Каре', 'Холодный блонд', 'Локоны', 'Шоколад', 'Пикси'],
  barber: ['Фейд', 'Кроп', 'Борода', 'Андеркат', 'Классика', 'Текстура'],
  nails: ['Нюд', 'Френч', 'Втирка', 'Миндаль', 'Красный', 'Дизайн'],
  brows: ['Ламинирование', 'Пушистые брови', 'Ресницы 2D', 'Хна', 'Мокрый эффект', 'Изгиб'],
  makeup: ['Свадебный', 'Вечерний', 'Нюд', 'Smoky', 'Съёмка', 'Дневной'],
  face: ['До/после', 'Сияние', 'Чистка', 'Массаж', 'Пилинг', 'Уход'],
  epilation: ['Гладкость', 'Шугаринг', 'Воск', 'Уход', 'Результат', 'Кабинет'],
  tattoo: ['', '', '', '', '', ''],
  piercing: ['Хеликс', 'Мочка', 'Нос', 'Трагус', 'Пупок', 'Украшения'],
};

const INK_GRADIENTS: Array<[string, string]> = [
  ['#0D1428', '#4A5D89'], ['#1E2A47', '#7C5CFF'], ['#33456C', '#0D1428'], ['#1E2A47', '#C2577A'], ['#4A5D89', '#1E2A47'], ['#0D1428', '#6C7FD8'],
];

const PORTFOLIO_GRADIENTS: Array<[string, string]> = [
  ['#3E7BFA', '#7C5CFF'], ['#D98BA6', '#E6A06C'], ['#7C5CFF', '#C2577A'], ['#2BA6A0', '#6C7FD8'],
  ['#1E2A47', '#7C5CFF'], ['#E6A06C', '#D98BA6'],
];

export const MASTERS: Master[] = MASTER_SEEDS.map((m, i) => {
  const id = masterIdByKey(m.key);
  const caps = PORTFOLIO_CAPTIONS[m.categories[0]];
  const styles = m.styles ?? [];
  const isInk = m.categories[0] === 'tattoo';
  const isNails = m.categories[0] === 'nails';
  const nailTags = isNails ? nailSpecFor(m.key) : [];
  // специализация для поиска по фото: ногти — свои признаки, остальное — из прайса и узких профилей
  const spec = [...new Set([...nailTags, ...(m.services.includes('nails_pedi') ? ['pedicure'] : []), ...specFor(m)])];
  // у тату-мастера — 2 работы на каждый стиль, подпись берётся из названия стиля
  const count = isInk ? Math.max(6, styles.length * 2) : isNails ? 6 : 4 + (i % 3);
  // у мастера маникюра работы описаны признаками (поиск по фото) и рисуются иллюстрацией
  const looks = isNails ? nailLooks(m.key, nailTags, count) : [];
  const workCat = m.categories[0];
  const tagsFor = isNails ? [] : portfolioTags(m.key, spec, workCat, count, isInk ? Array.from({ length: count }, (_, k) => STYLE_TAG[styles[k % styles.length]] ?? null) : undefined);
  const portfolio: Photo[] = Array.from({ length: count }, (_, k) => ({
    id: uuid('f2', i * 10 + k),
    url: null,
    gradient: (isInk ? INK_GRADIENTS : PORTFOLIO_GRADIENTS)[(i + k) % (isInk ? INK_GRADIENTS : PORTFOLIO_GRADIENTS).length],
    caption: isNails ? nailCaption(looks[k]) : isInk ? tr(CAPTIONS, caps[k % caps.length], 'портфолио') : tagsFor[k]?.length ? tagCaption(tagsFor[k]) : tr(CAPTIONS, caps[k % caps.length], 'портфолио'),
    style: isInk ? styles[k % styles.length] : null,
    nail: isNails ? looks[k] : null,
    tags: isNails ? [...lookTags(looks[k]), ...(spec.includes('pedicure') && k === count - 1 ? ['pedicure'] : [])] : tagsFor[k],
  }));
  return {
    id,
    salon_id: m.salon ? SALON_IDS[m.salon] : null,
    city: m.salon ? SALONS_SEED.find((x) => x.id === SALON_IDS[m.salon!])!.city : DISTRICTS.find((d) => d.id === m.place!.district)!.city,
    name: m.name,
    role: tr(ROLES, m.role, 'роли мастера'),
    categories: m.categories,
    experience_years: m.experience_years,
    rating: m.rating,
    reviews_count: m.reviews_count,
    bio: text(m.bio),
    styles,
    nail_tags: nailTags,
    spec_tags: spec,
    avatar: { id: uuid('f3', i), url: null, gradient: AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length], caption: { ru: '', kk: '', en: '' } },
    portfolio,
    service_ids: SERVICES.filter((s) => s.master_ids.includes(id)).map((s) => s.id),
    working_days: m.working_days,
    working_hours: m.working_hours,
    break_hours: m.working_hours.end > '17:00' && m.working_hours.start < '13:00' ? { start: '14:00', end: '14:30' } : null,
    home_visit: !!m.home_visit,
    district: m.place?.district ?? null,
    address: m.place?.address ?? null,
    lat: m.place?.lat ?? null,
    lng: m.place?.lng ?? null,
    phone: m.salon ? null : `+7701555${String(1000 + i).slice(-4)}`,
    prepay_policy: m.place ? seedPrepayPolicy(m.place.price_level, m.categories.some((c) => c === 'tattoo' || c === 'piercing')) : null,
  };
});

export const PRIVATE_PRICE_LEVEL: Record<string, 1 | 2 | 3> = Object.fromEntries(
  MASTER_SEEDS.filter((m) => m.place).map((m) => [masterIdByKey(m.key), m.place!.price_level]),
);
