import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Lang, LocalizedText } from '@/types';
import { ru, type TKey } from './ru';
import { kk } from './kk';
import { en } from './en';
import { storage } from '@/lib/storage';
import { useCity } from '@/hooks/useCity';
import { LOCALES, localize, setCurrentLang } from '@/lib/locale';

export type { Lang };
const dicts: Record<Lang, Record<TKey, string>> = { ru, kk, en };
const LANG_KEY = 'lang';
const isLang = (v: unknown): v is Lang => v === 'ru' || v === 'kk' || v === 'en';

type Vars = Record<string, string | number>;

interface I18nValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TKey, vars?: Vars) => string;
  /** «5 отзывов» / «5 reviews» — формы выбираются через Intl.PluralRules */
  plural: (n: number, key: TKey, withNumber?: boolean) => string;
  /** переводимый текст из данных ({ ru, kk, en }) на текущем языке */
  l: (text: LocalizedText | string | null | undefined) => string;
}

function interpolate(s: string, vars?: Vars) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Порядок категорий CLDR: формы в словаре перечисляются через «|» в этом порядке (лишние категории берут последнюю форму) */
const ORDER: Intl.LDMLPluralRule[] = ['zero', 'one', 'two', 'few', 'many', 'other'];
const rulesCache = new Map<Lang, { rules: Intl.PluralRules; cats: Intl.LDMLPluralRule[] }>();
function pluralIndex(lang: Lang, n: number, forms: number): number {
  let r = rulesCache.get(lang);
  if (!r) {
    const rules = new Intl.PluralRules(LOCALES[lang]);
    const cats = ORDER.filter((c) => rules.resolvedOptions().pluralCategories.includes(c));
    r = { rules, cats };
    rulesCache.set(lang, r);
  }
  return Math.min(Math.max(0, r.cats.indexOf(r.rules.select(n))), forms - 1);
}

const Ctx = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = storage.get<string>(LANG_KEY);
    // по умолчанию — русский; выбранный язык запоминается в localStorage
    return isLang(saved) ? saved : 'ru';
  });
  setCurrentLang(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setCurrentLang(l);
    setLangState(l);
    storage.set(LANG_KEY, l);
  }, []);

  const { city } = useCity();

  const value = useMemo<I18nValue>(() => {
    const dict = dicts[lang];
    const raw = (key: TKey) => dict[key] ?? ru[key] ?? key;
    // формы названия выбранного города доступны во всех строках: {city} {cityIn} {cityGen} {cityAdj} {other}
    const other = city === 'almaty' ? 'astana' : 'almaty';
    const cityVars: Vars = {
      city: raw(`city.${city}` as TKey),
      cityIn: raw(`city.${city}.in` as TKey),
      cityGen: raw(`city.${city}.gen` as TKey),
      cityAdj: raw(`city.${city}.adj` as TKey),
      other: raw(`city.${other}` as TKey),
    };
    const t = (key: TKey, vars?: Vars) => interpolate(raw(key), { ...cityVars, ...vars });
    const plural = (n: number, key: TKey, withNumber = true) => {
      const forms = raw(key).split('|');
      const word = forms[pluralIndex(lang, n, forms.length)];
      return withNumber ? `${n} ${word}` : word;
    };
    const l = (text: LocalizedText | string | null | undefined) => localize(text, lang);
    return { lang, setLang, t, plural, l };
  }, [lang, setLang, city]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useT(): I18nValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useT must be used inside I18nProvider');
  return v;
}

export type { TKey };
