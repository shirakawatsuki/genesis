import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { City } from '@/types';
import { api } from '@/api';
import { storage } from '@/lib/storage';

interface CityValue {
  city: City;
  /** пользователь явно выбрал или подтвердил город (или пришёл по ссылке с городом) */
  confirmed: boolean;
  setCity: (c: City) => void;
  confirm: () => void;
}

const Ctx = createContext<CityValue | null>(null);

export function CityProvider({ children }: { children: ReactNode }) {
  const [city, setCityState] = useState<City>(() => {
    const saved = storage.get<string>('city');
    return api.meta.isCity(saved) ? saved : api.meta.defaultCity();
  });
  const [confirmed, setConfirmed] = useState<boolean>(() => storage.get<boolean>('city_confirmed') === true);

  const confirm = useCallback(() => {
    setConfirmed(true);
    storage.set('city_confirmed', true);
  }, []);
  const setCity = useCallback(
    (c: City) => {
      setCityState(c);
      storage.set('city', c);
      confirm();
    },
    [confirm],
  );
  const value = useMemo(() => ({ city, confirmed, setCity, confirm }), [city, confirmed, setCity, confirm]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCity(): CityValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCity outside CityProvider');
  return v;
}

/** Путь с префиксом текущего города: cityPath('/catalog') → '/astana/catalog' */
export function cityHref(city: City, path = '/'): string {
  return `/${city}${path === '/' ? '' : path}`;
}

export function useCityPath() {
  const { city } = useCity();
  return useCallback((path = '/') => cityHref(city, path), [city]);
}
