import type { Lang, LocalizedText } from '@/types';

/**
 * Текущий язык для форматирования и для слоя данных.
 * Его выставляет I18nProvider; чистые функции (formatPrice, api-ошибки) читают отсюда.
 */
export const LOCALES: Record<Lang, string> = { ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' };

let current: Lang = 'ru';
export const setCurrentLang = (l: Lang) => {
  current = l;
};
export const currentLang = (): Lang => current;
export const currentLocale = (): string => LOCALES[current];

/** Текст из данных на текущем (или указанном) языке; падение назад — ru */
export function localize(text: LocalizedText | string | null | undefined, lang: Lang = current): string {
  if (text == null) return '';
  if (typeof text === 'string') return text;
  return text[lang] || text.ru || '';
}

/** Первый подходящий язык браузера: ru / kk (kz) / en; иначе ru */
export function detectBrowserLang(): Lang {
  try {
    const list = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const raw of list) {
      const code = raw.toLowerCase().split('-')[0];
      if (code === 'ru') return 'ru';
      if (code === 'kk' || code === 'kz') return 'kk';
      if (code === 'en') return 'en';
    }
  } catch {
    /* ignore */
  }
  return 'ru';
}

/** Все языковые варианты одной строки — для поиска по любому языку */
export function allLangs(text: LocalizedText | string): string {
  return typeof text === 'string' ? text : `${text.ru} ${text.kk} ${text.en}`;
}
