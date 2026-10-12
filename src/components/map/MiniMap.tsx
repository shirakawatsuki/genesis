import { MapView } from './MapView';
import type { MapMarker } from './types';
import s from '@/components/cards/detail.module.css';

/** Небольшая неинтерактивная карта с одной меткой — для страницы салона/мастера */
export function MiniMap({ marker, ariaLabel }: { marker: MapMarker; ariaLabel: string }) {
  return (
    <div className={s.mini}>
      <MapView center={[marker.lat, marker.lng]} zoom={15} markers={[marker]} cluster={false} interactive={false} ariaLabel={ariaLabel} />
    </div>
  );
}
