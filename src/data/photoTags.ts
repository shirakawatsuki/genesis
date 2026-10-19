import type { Category, LocalizedText, TattooStyle } from '@/types';
import { NAIL_TAG_GROUPS, NAIL_TAG_LABEL } from './nails';
import { seeded } from '@/lib/rand';

/**
 * Теги поиска по фото для всех категорий: группы, подписи на трёх языках,
 * связь «услуга → теги» (специализация из прайса) и узкие специалисты.
 * Мастеру приписываются только теги услуг, которые реально есть в его прайсе.
 */
const L = (ru: string, kk: string, en: string): LocalizedText => ({ ru, kk, en });

export interface TagGroup {
  id: string;
  label: LocalizedText;
  /** один вариант (длина, размер) или несколько */
  single?: boolean;
  tags: string[];
}

export const TAG_LABEL: Record<string, LocalizedText> = {
  ...(NAIL_TAG_LABEL as Record<string, LocalizedText>),
  pedicure: L('педикюр', 'педикюр', 'pedicure'),
  // волосы
  'hair.short': L('короткие', 'қысқа', 'short'), 'hair.medium': L('средние', 'орташа', 'medium'), 'hair.long': L('длинные', 'ұзын', 'long'),
  'hair.blond': L('блонд', 'блонд', 'blonde'), 'hair.airtouch': L('airtouch', 'airtouch', 'AirTouch'), 'hair.balayage': L('балаяж', 'балаяж', 'balayage'), 'hair.bright': L('яркие цвета', 'ашық түстер', 'bright colours'),
  'hair.bob': L('каре', 'каре', 'bob'), 'hair.cascade': L('каскад', 'каскад', 'layered cut'), 'hair.pixie': L('пикси', 'пикси', 'pixie'),
  'hair.styling': L('укладка', 'сәндеу', 'styling'), 'hair.curls': L('кудри', 'бұйра', 'curls'), 'hair.extensions': L('наращивание', 'ұзарту', 'extensions'), 'hair.event': L('причёска на той / свадьбу', 'тойға / үйлену тойына шаш үлгісі', 'updo for a toi / wedding'),
  // брови и ресницы
  'brows.lami': L('ламинирование', 'ламинация', 'lamination'), 'brows.tint': L('окрашивание', 'бояу', 'tinting'), 'brows.arch': L('архитектура бровей', 'қас архитектурасы', 'brow mapping'), 'brows.pmu': L('перманент', 'перманент', 'permanent make-up'),
  'lash.classic': L('ресницы: классика', 'кірпік: классика', 'lashes: classic'), 'lash.volume': L('ресницы 2D–5D', 'кірпік 2D–5D', 'lashes 2D–5D'), 'lash.fox': L('лисий эффект', 'түлкі эффекті', 'fox eye'), 'lash.wet': L('мокрый эффект', 'дымқыл эффект', 'wet look'),
  // макияж
  'mk.day': L('дневной', 'күндізгі', 'day'), 'mk.evening': L('вечерний', 'кешкі', 'evening'), 'mk.wedding': L('свадебный', 'үйлену тойы', 'wedding'), 'mk.smoky': L('smoky eyes', 'smoky eyes', 'smoky eyes'), 'mk.stage': L('сценический / креативный', 'сахналық / креативті', 'stage / creative'), 'mk.lifting': L('лифтинг-макияж', 'лифтинг-макияж', 'lifting make-up'),
  // лицо
  'face.clean': L('чистка', 'тазалау', 'cleansing'), 'face.peel': L('пилинг', 'пилинг', 'peel'), 'face.massage': L('массаж лица', 'бет массажы', 'facial massage'), 'face.acne': L('уход от акне', 'акнеге қарсы күтім', 'acne care'), 'face.hydra': L('увлажнение', 'ылғалдандыру', 'hydration'),
  // эпиляция
  'ep.sugar': L('шугаринг', 'шугаринг', 'sugaring'), 'ep.wax': L('воск', 'балауыз', 'wax'), 'ep.laser': L('лазер', 'лазер', 'laser'),
  'ep.legs': L('ноги', 'аяқ', 'legs'), 'ep.bikini': L('бикини', 'бикини', 'bikini'), 'ep.arms': L('руки и подмышки', 'қол және қолтық', 'arms & underarms'), 'ep.face': L('лицо', 'бет', 'face'),
  // барбер
  'bb.fade': L('фейд', 'фейд', 'fade'), 'bb.undercut': L('андеркат', 'андеркат', 'undercut'), 'bb.classic': L('классика', 'классика', 'classic'), 'bb.crop': L('кроп', 'кроп', 'crop'),
  'bb.beard': L('борода', 'сақал', 'beard'), 'bb.razor': L('бритьё опасной бритвой', 'ұстарамен қырыну', 'straight-razor shave'), 'bb.design': L('дизайн-узоры', 'өрнек-дизайн', 'hair tattoo designs'),
  // тату
  'tt.minimal': L('минимализм', 'минимализм', 'minimal'), 'tt.fineline': L('файн-лайн', 'файн-лайн', 'fine line'), 'tt.realism': L('реализм', 'реализм', 'realism'), 'tt.oldschool': L('олд скул', 'олд скул', 'old school'), 'tt.graphic': L('графика', 'графика', 'graphic'), 'tt.watercolor': L('акварель', 'акварель', 'watercolour'), 'tt.kazakh': L('казахский орнамент', 'қазақ ою-өрнегі', 'Kazakh ornament'),
  'tt.small': L('маленькая', 'кішкентай', 'small'), 'tt.medium': L('средняя', 'орташа', 'medium'), 'tt.large': L('крупная', 'үлкен', 'large'),
  'tt.bw': L('ч/б', 'ақ-қара', 'black & grey'), 'tt.color': L('цветная', 'түрлі түсті', 'colour'), 'tt.coverup': L('перекрытие старого тату', 'ескі татуды жабу', 'cover-up'),
  // пирсинг
  'pc.ear': L('ухо', 'құлақ', 'ear'), 'pc.nose': L('нос', 'мұрын', 'nose'), 'pc.brow': L('бровь', 'қас', 'eyebrow'), 'pc.lip': L('губа', 'ерін', 'lip'), 'pc.navel': L('пупок', 'кіндік', 'navel'),
  'pc.helix': L('хеликс', 'хеликс', 'helix'), 'pc.tragus': L('трагус', 'трагус', 'tragus'), 'pc.septum': L('септум', 'септум', 'septum'), 'pc.industrial': L('индастриал', 'индастриал', 'industrial'),
  'pc.titanium': L('титан', 'титан', 'titanium'), 'pc.gold': L('золото', 'алтын', 'gold'), 'pc.steel': L('хирургическая сталь', 'хирургиялық болат', 'surgical steel'),
};

const G = (id: string, ru: string, kk: string, en: string, tags: string[], single = false): TagGroup => ({ id, label: L(ru, kk, en), tags, single });

export const PHOTO_GROUPS: Record<Category, TagGroup[]> = {
  hair: [
    G('length', 'Длина', 'Ұзындығы', 'Length', ['hair.short', 'hair.medium', 'hair.long'], true),
    G('color', 'Окрашивание', 'Бояу', 'Colour', ['hair.blond', 'hair.airtouch', 'hair.balayage', 'hair.bright']),
    G('cut', 'Стрижка', 'Шаш қию', 'Cut', ['hair.bob', 'hair.cascade', 'hair.pixie']),
    G('style', 'Укладка и причёски', 'Сәндеу және шаш үлгілері', 'Styling', ['hair.styling', 'hair.curls', 'hair.extensions', 'hair.event']),
  ],
  nails: [
    G('length', 'Длина', 'Ұзындығы', 'Length', NAIL_TAG_GROUPS.length, true),
    G('shape', 'Форма', 'Пішіні', 'Shape', NAIL_TAG_GROUPS.shape, true),
    G('technique', 'Техника', 'Техника', 'Technique', NAIL_TAG_GROUPS.technique),
    G('design', 'Дизайн', 'Дизайн', 'Design', [...NAIL_TAG_GROUPS.design, 'pedicure']),
  ],
  brows: [
    G('brows', 'Брови', 'Қас', 'Brows', ['brows.lami', 'brows.tint', 'brows.arch', 'brows.pmu']),
    G('lashes', 'Ресницы', 'Кірпік', 'Lashes', ['lash.classic', 'lash.volume', 'lash.fox', 'lash.wet']),
  ],
  makeup: [G('type', 'Образ', 'Бейне', 'Look', ['mk.day', 'mk.evening', 'mk.wedding', 'mk.smoky', 'mk.stage', 'mk.lifting'])],
  face: [G('care', 'Уход', 'Күтім', 'Treatment', ['face.clean', 'face.peel', 'face.massage', 'face.acne', 'face.hydra'])],
  epilation: [
    G('method', 'Метод', 'Әдіс', 'Method', ['ep.sugar', 'ep.wax', 'ep.laser']),
    G('zone', 'Зона', 'Аймақ', 'Area', ['ep.legs', 'ep.bikini', 'ep.arms', 'ep.face']),
  ],
  barber: [
    G('cut', 'Стрижка', 'Шаш қию', 'Cut', ['bb.fade', 'bb.undercut', 'bb.classic', 'bb.crop']),
    G('extra', 'Борода и детали', 'Сақал және бөлшектер', 'Beard & details', ['bb.beard', 'bb.razor', 'bb.design']),
  ],
  tattoo: [
    G('style', 'Стиль', 'Стиль', 'Style', ['tt.minimal', 'tt.fineline', 'tt.realism', 'tt.oldschool', 'tt.graphic', 'tt.watercolor', 'tt.kazakh']),
    G('size', 'Размер', 'Өлшемі', 'Size', ['tt.small', 'tt.medium', 'tt.large'], true),
    G('color', 'Цвет', 'Түсі', 'Colour', ['tt.bw', 'tt.color'], true),
    G('work', 'Работа', 'Жұмыс', 'Work', ['tt.coverup']),
  ],
  piercing: [
    G('zone', 'Зона', 'Аймақ', 'Area', ['pc.ear', 'pc.nose', 'pc.brow', 'pc.lip', 'pc.navel']),
    G('type', 'Тип', 'Түрі', 'Type', ['pc.helix', 'pc.tragus', 'pc.septum', 'pc.industrial']),
    G('material', 'Украшение', 'Әшекей', 'Jewellery', ['pc.titanium', 'pc.gold', 'pc.steel'], true),
  ],
};

export const TAG_CATEGORY: Record<string, Category> = Object.fromEntries(
  (Object.entries(PHOTO_GROUPS) as Array<[Category, TagGroup[]]>).flatMap(([c, gs]) => gs.flatMap((g) => g.tags.map((t) => [t, c]))),
);
export const TAG_GROUP: Record<string, string> = Object.fromEntries(
  Object.values(PHOTO_GROUPS).flatMap((gs) => gs.flatMap((g) => g.tags.map((t) => [t, `${TAG_CATEGORY[g.tags[0]]}.${g.id}`]))),
);

/** Услуга из прайса → какие работы мастер делает. Специализация = объединение по его услугам. */
export const SERVICE_TAGS: Record<string, string[]> = {
  hair_cut: ['hair.bob', 'hair.cascade', 'hair.pixie', 'hair.short', 'hair.medium'],
  hair_color: ['hair.blond', 'hair.bright', 'hair.medium', 'hair.long'],
  hair_balayage: ['hair.balayage', 'hair.airtouch', 'hair.blond', 'hair.long'],
  hair_style: ['hair.styling', 'hair.curls'],
  hair_evening: ['hair.event', 'hair.curls', 'hair.styling', 'hair.long'],
  barber_cut: ['bb.fade', 'bb.undercut', 'bb.classic', 'bb.crop'],
  barber_combo: ['bb.beard'],
  barber_beard: ['bb.beard'],
  barber_shave: ['bb.razor'],
  brows_shape: ['brows.arch', 'brows.tint'],
  brows_lami: ['brows.lami'],
  lash_ext: ['lash.classic', 'lash.volume', 'lash.fox', 'lash.wet'],
  makeup_day: ['mk.day', 'mk.lifting'],
  makeup_evening: ['mk.evening', 'mk.smoky'],
  makeup_wedding: ['mk.wedding'],
  face_clean: ['face.clean', 'face.acne'],
  face_massage: ['face.massage', 'face.hydra'],
  face_peel: ['face.peel', 'face.acne'],
  epil_legs_low: ['ep.sugar', 'ep.legs'],
  epil_legs_full: ['ep.sugar', 'ep.legs'],
  epil_arm: ['ep.wax', 'ep.arms'],
  epil_bikini: ['ep.sugar', 'ep.bikini'],
  tattoo_mini: ['tt.small'],
  tattoo_session: ['tt.medium', 'tt.large'],
  tattoo_coverup: ['tt.coverup', 'tt.large'],
  pierce_lobe: ['pc.ear'],
  pierce_cartilage: ['pc.ear', 'pc.helix', 'pc.tragus', 'pc.industrial'],
  pierce_nose: ['pc.nose', 'pc.septum'],
  pierce_navel: ['pc.navel'],
  pierce_swap: ['pc.titanium', 'pc.gold', 'pc.steel'],
  nails_pedi: ['pedicure'],
};

/**
 * Узкие специалисты (минимум двое в каждой категории): специализация задана явно и уже прайса —
 * такие мастера идут первыми, когда запрос попадает в их профиль. Теги — только из их реальных услуг.
 */
const NARROW: Record<string, string[]> = {
  // волосы: праздничные причёски и колористы
  lum5: ['hair.event', 'hair.styling', 'hair.curls', 'hair.long'],
  orc4: ['hair.event', 'hair.curls', 'hair.styling'],
  lum1: ['hair.blond', 'hair.airtouch', 'hair.balayage', 'hair.long'],
  esh2: ['hair.blond', 'hair.airtouch', 'hair.balayage'],
  stp2: ['hair.bob', 'hair.pixie', 'hair.short', 'hair.styling'],
  // брови и ресницы
  mono2: ['lash.volume', 'lash.fox', 'lash.wet', 'lash.classic'],
  mnt2: ['lash.classic', 'lash.volume', 'lash.wet'],
  vel1: ['brows.arch', 'brows.lami', 'brows.tint'],
  p4: ['brows.arch', 'brows.tint', 'brows.lami'],
  // макияж: свадебный и вечерний
  p3: ['mk.wedding', 'mk.evening', 'mk.lifting', 'hair.event'],
  ap3: ['mk.wedding', 'mk.lifting', 'hair.event'],
  orc2: ['mk.smoky', 'mk.evening', 'mk.wedding'],
  // лицо
  lum4: ['face.acne', 'face.clean', 'face.peel'],
  tum1: ['face.massage', 'face.hydra'],
  orc3: ['face.peel', 'face.acne', 'face.clean'],
  // эпиляция
  sau3: ['ep.sugar', 'ep.bikini', 'ep.legs'],
  aru3: ['ep.sugar', 'ep.bikini'],
  // барберы: фейд и бритьё
  fade1: ['bb.fade', 'bb.crop'],
  fade2: ['bb.fade', 'bb.beard'],
  nf1: ['bb.fade', 'bb.crop'],
  tul3: ['bb.classic', 'bb.razor', 'bb.beard'],
  qyr3: ['bb.beard', 'bb.razor', 'bb.classic'],
  // пирсинг: ухо и нос
  pp1: ['pc.ear', 'pc.helix', 'pc.tragus', 'pc.industrial', 'pc.titanium'],
  pp2: ['pc.nose', 'pc.septum', 'pc.navel', 'pc.titanium'],
  pp4: ['pc.navel', 'pc.nose', 'pc.steel'],
};

const STYLE_TAG: Record<TattooStyle, string> = {
  minimal: 'tt.minimal', fineline: 'tt.fineline', realism: 'tt.realism', oldschool: 'tt.oldschool',
  graphic: 'tt.graphic', blackwork: 'tt.graphic', dotwork: 'tt.graphic', watercolor: 'tt.watercolor', lettering: 'tt.minimal',
};
/** мастера, которые работают с казахским орнаментом */
const KAZAKH = new Set(['ink1', 'nm1']);

/** Специализация мастера по всем его категориям (кроме ногтей — у них отдельные nail_tags) */
export function specFor(m: { key: string; categories: Category[]; services: string[]; styles?: TattooStyle[] }): string[] {
  if (NARROW[m.key]) return NARROW[m.key];
  const out = new Set<string>();
  for (const code of m.services) for (const tg of SERVICE_TAGS[code] ?? []) out.add(tg);
  if (m.categories.includes('tattoo')) {
    const styles = m.styles ?? [];
    for (const st of styles) out.add(STYLE_TAG[st]);
    if (KAZAKH.has(m.key)) out.add('tt.kazakh');
    out.add(styles.some((s) => s === 'watercolor' || s === 'oldschool') ? 'tt.color' : 'tt.bw');
    if (styles.includes('realism')) {
      out.delete('tt.small');
      out.add('tt.large');
    }
  }
  if (m.categories.includes('piercing') && !['pc.titanium', 'pc.gold', 'pc.steel'].some((x) => out.has(x))) out.add('pc.titanium');
  return [...out];
}

/** Теги работ портфолио: 1–3 тега из специализации мастера в категории работы */
export function portfolioTags(key: string, spec: string[], category: Category, count: number, styleTags?: Array<string | null>): string[][] {
  const rnd = seeded(`ptags-${key}`);
  const own = spec.filter((t) => TAG_CATEGORY[t] === category);
  if (!own.length) return Array.from({ length: count }, () => []);
  return Array.from({ length: count }, (_, k) => {
    const set = new Set<string>([own[k % own.length]]);
    if (styleTags?.[k]) set.add(styleTags[k]!);
    if (own.length > 1 && rnd() < 0.7) set.add(own[Math.floor(rnd() * own.length)]);
    if (own.length > 2 && rnd() < 0.35) set.add(own[Math.floor(rnd() * own.length)]);
    return [...set];
  });
}

export const tagCaption = (tags: string[]): LocalizedText => {
  const parts = tags.slice(0, 2).map((t) => TAG_LABEL[t]).filter(Boolean);
  return { ru: parts.map((p) => p.ru).join(' · '), kk: parts.map((p) => p.kk).join(' · '), en: parts.map((p) => p.en).join(' · ') };
};

export { STYLE_TAG };
