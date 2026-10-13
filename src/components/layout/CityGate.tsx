import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { api } from '@/api';
import { useCity } from '@/hooks/useCity';
import NotFound from '@/pages/NotFound';

/** Старые пути без города (/catalog, /map, /salon/…) — перенаправляем на сохранённый город */
const LEGACY = ['catalog', 'map', 'salon', 'master', 'book'];

/** Проверяет :city в URL и синхронизирует его с выбранным городом */
export function CityGate() {
  const { city: param } = useParams();
  const { city, setCity } = useCity();
  const loc = useLocation();
  const valid = api.meta.isCity(param);

  useEffect(() => {
    if (valid && param !== city) setCity(param);
  }, [valid, param, city, setCity]);

  if (!valid) {
    if (param && LEGACY.includes(param)) return <Navigate to={`/${city}${loc.pathname}${loc.search}${loc.hash}`} replace />;
    return <NotFound />;
  }
  return <Outlet />;
}

export function RootRedirect() {
  const { city } = useCity();
  const loc = useLocation();
  return <Navigate to={`/${city}${loc.search}${loc.hash}`} replace />;
}
