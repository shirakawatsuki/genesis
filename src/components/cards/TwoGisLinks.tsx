import type { City } from '@/types';
import { useT } from '@/i18n';
import { Icon } from '@/components/ui';
import { twoGisPlaceUrl, twoGisRouteUrl } from '@/lib/twogis';
import { cx } from '@/lib/cx';
import s from './cards.module.css';

interface Props {
  city: City;
  lat: number;
  lng: number;
  /** название места — для aria-label */
  name: string;
  /** компактные ссылки (карточки) или кнопки (страница салона, карточка на карте) */
  variant?: 'inline' | 'buttons';
  className?: string;
}

/** «Открыть в 2GIS» и «Маршрут» — открываются в новой вкладке */
export function TwoGisLinks({ city, lat, lng, name, variant = 'inline', className }: Props) {
  const { t } = useT();
  return (
    <div className={cx(variant === 'buttons' ? s.gisBtns : s.gisLinks, className)}>
      <a href={twoGisPlaceUrl(city, lat, lng)} target="_blank" rel="noopener noreferrer" aria-label={`${t('gis.open')}: ${name}`}>
        <Icon name="external" size={15} />
        {t('gis.open')}
      </a>
      <a href={twoGisRouteUrl(city, lat, lng)} target="_blank" rel="noopener noreferrer" aria-label={`${t('gis.route')}: ${name}`}>
        <Icon name="route" size={15} />
        {t('gis.route')}
      </a>
    </div>
  );
}
