import { useCallback, useEffect, useRef, useState } from 'react';

/** Загрузка данных с повтором и «потяните, чтобы обновить» */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);

  const load = useCallback(
    async (soft = false) => {
      const id = ++seq.current;
      if (soft) setRefreshing(true);
      else setLoading(true);
      try {
        const v = await run();
        if (id === seq.current) {
          setData(v);
          setError(null);
        }
      } catch (e) {
        if (id === seq.current) setError(e);
      } finally {
        if (id === seq.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [run],
  );

  useEffect(() => {
    load();
  }, [load]);

  return { data, error, loading, refreshing, reload: () => load(false), refresh: () => load(true), setData };
}
