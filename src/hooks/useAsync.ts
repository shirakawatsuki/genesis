import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { toApiError } from '@/api';
import { useT } from '@/i18n';
import type { ApiError } from '@/types';

export interface AsyncState<T> {
  data: T | undefined;
  error: ApiError | null;
  loading: boolean;
  reload: () => void;
  setData: (fn: (prev: T | undefined) => T | undefined) => void;
}

/** Загрузка данных из api-слоя: loading / error({detail}) / data, с защитой от гонок */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList): AsyncState<T> {
  const [data, setDataState] = useState<T | undefined>(undefined);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
  // имена и адреса из данных зависят от языка (латиница в английской версии) — перезагружаем при смене
  const { lang } = useT();

  useEffect(() => {
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    fn().then(
      (d) => {
        if (id !== seq.current) return;
        setDataState(d);
        setLoading(false);
      },
      (e) => {
        if (id !== seq.current) return;
        setError(toApiError(e));
        setLoading(false);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, lang]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((f: (p: T | undefined) => T | undefined) => setDataState(f), []);
  return { data, error, loading, reload, setData };
}
