import { useLocation, useNavigate } from 'react-router-dom';
import type { City } from '@/types';
import { api } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useCity } from '@/hooks/useCity';
import { Icon } from '@/components/ui';
import { HeaderDropdown } from './HeaderDropdown';

/** Новый путь при смене города: /almaty/catalog?x → /astana/catalog?x; страницы салона/мастера/записи → главная города */
export function switchCityPath(pathname: string, search: string, to: City): string | null {
  const parts = pathname.split('/');
  if (!api.meta.isCity(parts[1])) return null;
  if (['salon', 'master', 'book'].includes(parts[2] ?? '')) return `/${to}`;
  const sp = new URLSearchParams(search);
  sp.delete('district'); // район другого города в фильтрах не имеет смысла
  const q = sp.toString();
  const rest = parts.slice(2).join('/');
  return `/${to}${rest ? '/' + rest : ''}${q ? '?' + q : ''}`;
}

export function CitySwitcher() {
  const { t } = useT();
  const { city, setCity } = useCity();
  const loc = useLocation();
  const navigate = useNavigate();
  return (
    <HeaderDropdown
      value={city}
      label={`${t('city.label')}: ${t(`city.${city}` as TKey)}`}
      leading={<Icon name="pin" size={15} />}
      display={t(`city.${city}` as TKey)}
      options={api.meta.cities().map((c) => ({ value: c.id, label: t(`city.${c.id}` as TKey) }))}
      onChange={(c) => {
        if (c === city) return;
        setCity(c);
        const next = switchCityPath(loc.pathname, loc.search, c);
        if (next) navigate(next);
      }}
    />
  );
}
