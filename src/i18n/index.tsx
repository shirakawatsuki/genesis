import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ru, type TKey } from './ru';
import { kk } from './kk';
import { storage } from '@/lib/storage';
import { useCity } from '@/hooks/useCity';

export type Lang = 'ru' | 'kk';
const dicts: Record<Lang, Record<TKey, string>> = { ru, kk };
const LANG_KEY = 'lang';

type Vars = Record<string, string | number>;

interface I18nValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TKey, vars?: Vars) => string;
  /** "5 отзывов" — склонение для ru, одна форма для kk */
  plural: (n: number, key: TKey, withNumber?: boolean) => string;
}

function interpolate(s: string, vars?: Vars) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

function ruForm(n: number, forms: string[]) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

const Ctx = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (storage.get<Lang>(LANG_KEY) === 'kk' ? 'kk' : 'ru'));

  useEffect(() => {
    document.documentElement.lang = lang === 'kk' ? 'kk' : 'ru';
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    storage.set(LANG_KEY, l);
  }, []);

  const { city } = useCity();

  const value = useMemo<I18nValue>(() => {
    const dict = dicts[lang];
    const raw = (key: TKey) => dict[key] ?? ru[key] ?? key;
    // формы названия выбранного города доступны во всех строках: {city} {cityIn} {cityGen} {cityAdj}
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
      const forms = (dict[key] ?? ru[key]).split('|');
      const word = forms.length === 3 ? ruForm(n, forms) : forms[0];
      return withNumber ? `${n} ${word}` : word;
    };
    return { lang, setLang, t, plural };
  }, [lang, setLang, city]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useT(): I18nValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useT must be used inside I18nProvider');
  return v;
}

export type { TKey };
