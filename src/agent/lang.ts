import type { Lang } from '@/types';

/** Буквы, которые есть только в казахском алфавите */
const KK = /[әғқңөұүһі]/i;
const CYR = /[а-яё]/i;
const LAT = /[a-z]/i;

/**
 * Язык сообщения: казахский — по специфическим буквам и частым словам, русский — кириллица, английский — латиница.
 * Смешанное сообщение — язык, слов которого больше.
 */
export function detectLang(text: string, fallback: Lang = 'ru'): Lang {
  const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  if (!words.length) return fallback;
  let kk = 0, ru = 0, en = 0;
  // короткие частицы — только целым словом, иначе «перенести», «мастер», «база» считаются казахскими
  const KK_WORDS = /^(?:иә|жоқ|бар|ма|ме|ба|бе|па|пе|мен|сіз|бос)$|^(?:сәлем|рахмет|керек|қалай|қашан|қайда|ертең|бүгін|маған|жазыл|кешке|таңертең|шаш|тырнақ|қас|кірпік|уақыт|баға|неше|қанша|тойға|ауыстыр|болдырма|көмектес)/;
  for (const w of words) {
    if (KK.test(w) || KK_WORDS.test(w)) kk++;
    else if (CYR.test(w)) ru++;
    else if (LAT.test(w)) en++;
  }
  // латинские названия салонов и «Kaspi» не делают сообщение английским
  if (kk && kk >= ru) return 'kk';
  if (ru >= en) return ru ? 'ru' : en ? 'en' : fallback;
  return 'en';
}
