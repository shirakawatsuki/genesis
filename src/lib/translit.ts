import type { Lang } from '@/types';
import { currentLang } from './locale';

/**
 * Имена и адреса из данных записаны кириллицей. В английской версии показываем их латиницей
 * (как в загранпаспорте), в казахской — переводим только служебные слова адреса.
 */
const MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ә: 'a', ғ: 'g', қ: 'k', ң: 'n', ө: 'o', ұ: 'u', ү: 'u', һ: 'h', і: 'i',
};

export function latin(text: string): string {
  return text.replace(/[Ѐ-ӿ]/g, (ch) => {
    const low = ch.toLowerCase();
    const r = MAP[low] ?? ch;
    return ch === low ? r : r.charAt(0).toUpperCase() + r.slice(1);
  });
}

/** Имя человека или название на языке интерфейса */
export function dataName(name: string, lang: Lang = currentLang()): string {
  return lang === 'en' ? latin(name) : name;
}

const PREFIX: Record<string, { en: (n: string) => string; kk: (n: string) => string }> = {
  'ул.': { en: (n) => `${n} St`, kk: (n) => `${n} көшесі` },
  'пр.': { en: (n) => `${n} Ave`, kk: (n) => `${n} даңғылы` },
  'мкр.': { en: (n) => `${n} Microdistrict`, kk: (n) => `${n} шағын ауданы` },
};
const EXTRA: Array<[RegExp, { en: string; kk: string }]> = [
  [/домашняя студия/, { en: 'home studio', kk: 'үй студиясы' }],
  [/кабинет (\S+)/, { en: 'room $1', kk: '$1-кабинет' }],
  [/\(выезд по городу\)/, { en: '(home visits across the city)', kk: '(қала бойынша барады)' }],
];

/** «ул. Толе би, 101» → «Tole bi St, 101» / «Толе би көшесі, 101» */
export function dataAddress(address: string | null | undefined, lang: Lang = currentLang()): string {
  if (!address || lang === 'ru') return address ?? '';
  const parts = address.split(/,\s*/).map((part) => {
    const m = part.match(/^(ул\.|пр\.|мкр\.)\s+(.+)$/);
    let out = m ? PREFIX[m[1]][lang](m[2]) : part;
    for (const [re, tr] of EXTRA) out = out.replace(re, tr[lang]);
    return out;
  });
  const joined = parts.join(', ');
  return lang === 'en' ? latin(joined) : joined;
}
