import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { parseFilters, toSearchParams, type UiFilters } from '@/lib/filters';

/** Фильтры, живущие в URL: ими можно поделиться, они переживают перезагрузку и общие для каталога и карты */
export function useFilters() {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo(() => parseFilters(sp), [sp]);
  const update = useCallback(
    (patch: Partial<UiFilters>) => {
      const next = { ...parseFilters(sp), ...patch };
      (Object.keys(next) as Array<keyof UiFilters>).forEach((k) => (next[k] === undefined || next[k] === '' || next[k] === false) && delete next[k]);
      setSp(toSearchParams(next), { replace: true });
    },
    [sp, setSp],
  );
  const reset = useCallback(() => setSp(new URLSearchParams(filters.q ? { q: filters.q } : {}), { replace: true }), [setSp, filters.q]);
  return { filters, update, reset };
}
