import type { LocalizedText, NailDesign, NailLook, NailTag, NailTagGroup } from '@/types';
import { seeded, pick } from '@/lib/rand';

const L = (ru: string, kk: string, en: string): LocalizedText => ({ ru, kk, en });

/** Признаки для поиска по фото: группы и подписи на трёх языках */
export const NAIL_TAG_GROUPS: Record<NailTagGroup, NailTag[]> = {
  length: ['short', 'medium', 'long', 'xlong'],
  shape: ['almond', 'square', 'stiletto', 'ballerina'],
  technique: ['gel', 'extension', 'acrylic', 'french'],
  design: ['solid', 'rhinestones', '3d', 'art', 'extreme'],
};

export const NAIL_TAG_LABEL: Record<NailTag, LocalizedText> = {
  short: L('короткие', 'қысқа', 'short'),
  medium: L('средние', 'орташа', 'medium'),
  long: L('длинные', 'ұзын', 'long'),
  xlong: L('экстра-длинные', 'экстра-ұзын', 'extra-long'),
  almond: L('миндаль', 'бадам', 'almond'),
  square: L('квадрат', 'шаршы', 'square'),
  stiletto: L('стилет', 'стилет', 'stiletto'),
  ballerina: L('балерина', 'балерина', 'ballerina'),
  gel: L('гель-лак', 'гель-лак', 'gel polish'),
  extension: L('наращивание', 'ұзарту', 'extensions'),
  acrylic: L('акрил', 'акрил', 'acrylic'),
  french: L('френч', 'френч', 'French'),
  solid: L('однотон', 'бір түсті', 'solid colour'),
  rhinestones: L('стразы', 'тастар', 'rhinestones'),
  '3d': L('3D-декор', '3D-декор', '3D décor'),
  art: L('рисунки', 'суреттер', 'hand-painted art'),
  extreme: L('экстрим / трэш-маникюр', 'экстрим / трэш-маникюр', 'extreme / trash nails'),
};

export const NAIL_GROUP_OF: Record<NailTag, NailTagGroup> = Object.fromEntries(
  (Object.entries(NAIL_TAG_GROUPS) as Array<[NailTagGroup, NailTag[]]>).flatMap(([g, tags]) => tags.map((t) => [t, g])),
) as Record<NailTag, NailTagGroup>;

/** Специализация мастеров маникюра (по ключу из masters.seed). Остальным — DEFAULT_SPEC. */
const DEFAULT_SPEC: NailTag[] = ['short', 'medium', 'almond', 'square', 'gel', 'french', 'solid'];
export const NAIL_SPECS: Record<string, NailTag[]> = {
  saya1: ['short', 'medium', 'almond', 'square', 'gel', 'french', 'solid', 'art'],
  gar1: ['short', 'medium', 'square', 'gel', 'solid', 'french'],
  gar2: ['short', 'square', 'gel', 'solid'],
  mono1: ['medium', 'long', 'almond', 'ballerina', 'gel', 'extension', 'art', 'rhinestones'],
  sau2: ['short', 'medium', 'square', 'gel', 'solid', 'french'],
  p1: ['short', 'medium', 'almond', 'gel', 'solid', 'french', 'art'],
  nur1: ['medium', 'long', 'square', 'ballerina', 'extension', 'gel', 'solid', 'french'],
  nur2: ['short', 'square', 'gel', 'solid'],
  mnt1: ['medium', 'almond', 'ballerina', 'gel', 'art', 'french', 'rhinestones'],
  aru2: ['short', 'square', 'gel', 'solid'],
  ap1: ['short', 'medium', 'almond', 'gel', 'french', 'solid'],
  // экстрим и сложный маникюр
  claw1: ['long', 'xlong', 'stiletto', 'ballerina', 'extension', 'acrylic', 'extreme', '3d', 'rhinestones', 'art'],
  claw2: ['long', 'xlong', 'stiletto', 'square', 'acrylic', 'extension', 'extreme', '3d'],
  bling1: ['long', 'xlong', 'almond', 'ballerina', 'extension', 'gel', 'rhinestones', '3d', 'extreme'],
  bling2: ['medium', 'long', 'almond', 'gel', 'french', 'rhinestones', 'art'],
  riot1: ['long', 'xlong', 'stiletto', 'square', 'acrylic', 'extension', 'extreme', '3d', 'rhinestones'],
  riot2: ['medium', 'long', 'almond', 'ballerina', 'gel', 'art', 'rhinestones'],
};
export const nailSpecFor = (key: string): NailTag[] => NAIL_SPECS[key] ?? DEFAULT_SPEC;

const PALETTES: Array<[string, string]> = [
  ['#E8C4B0', '#F6E7DF'], ['#C2304A', '#F2C14E'], ['#1B1B24', '#C0C0D0'], ['#E58FB5', '#FFFFFF'],
  ['#9A6BFF', '#F6D3FF'], ['#B9C3D6', '#F5F7FB'], ['#C6F23C', '#FF4FD8'], ['#7A1E3A', '#E6A06C'],
];
const EXTREME_PALETTES: Array<[string, string]> = [['#1B1B24', '#C6F23C'], ['#C2304A', '#1B1B24'], ['#FF4FD8', '#C6F23C'], ['#9A6BFF', '#1B1B24']];

const only = <T extends NailTag>(tags: NailTag[], group: NailTagGroup) => tags.filter((t) => NAIL_GROUP_OF[t] === group) as T[];

/** Работы в портфолио: детерминированно из специализации мастера */
export function nailLooks(key: string, spec: NailTag[], count: number): NailLook[] {
  const rnd = seeded(`nails-${key}`);
  const lengths = only<NailLook['length']>(spec, 'length');
  const shapes = only<NailLook['shape']>(spec, 'shape');
  const techs = only<NailLook['technique'][number]>(spec, 'technique');
  const designs = only<NailDesign>(spec, 'design');
  return Array.from({ length: count }, (_, k) => {
    const extremeOne = designs.includes('extreme') && k % 3 !== 2;
    const design = new Set<NailDesign>();
    if (extremeOne) design.add('extreme');
    design.add(pick(rnd, designs.filter((d) => d !== 'extreme').length ? designs.filter((d) => d !== 'extreme') : designs));
    if (rnd() < 0.4 && designs.length > 1) design.add(pick(rnd, designs));
    const technique = new Set([pick(rnd, techs)]);
    if (rnd() < 0.35 && techs.length > 1) technique.add(pick(rnd, techs));
    return {
      length: extremeOne && lengths.includes('xlong') ? 'xlong' : pick(rnd, lengths),
      shape: extremeOne && shapes.includes('stiletto') ? 'stiletto' : shapes[(k + Math.floor(rnd() * 2)) % shapes.length],
      technique: [...technique],
      design: [...design],
      colors: pick(rnd, extremeOne ? EXTREME_PALETTES : PALETTES),
    };
  });
}

/** Подпись работы: «миндаль · стразы» */
export function nailCaption(look: NailLook): LocalizedText {
  const parts = [NAIL_TAG_LABEL[look.shape], NAIL_TAG_LABEL[look.design[0]]];
  return { ru: parts.map((p) => p.ru).join(' · '), kk: parts.map((p) => p.kk).join(' · '), en: parts.map((p) => p.en).join(' · ') };
}

/** Все теги работы — для сравнения с запросом */
export const lookTags = (l: NailLook): NailTag[] => [l.length, l.shape, ...l.technique, ...l.design];
