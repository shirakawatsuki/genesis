import { useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { City } from '@/types';
import { useToast } from '@/components/ui';
import { useT } from '@/i18n';

/** Если салон/мастер из другого города — переключаем город в URL (а значит и в приложении) */
export function useCityMatch(entityCity: City | undefined) {
  const { city } = useParams();
  const loc = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { t } = useT();
  useEffect(() => {
    if (!entityCity || entityCity === city) return;
    const rest = loc.pathname.split('/').slice(2).join('/');
    navigate(`/${entityCity}/${rest}${loc.search}`, { replace: true });
    toast.show(t('city.otherCity', { cityIn: t(`city.${entityCity}.in`) }), 'info');
  }, [entityCity, city]); // eslint-disable-line react-hooks/exhaustive-deps
}
