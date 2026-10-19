import { forwardRef, lazy, Suspense } from 'react';
import type { MapHandle, MapProviderProps } from './types';
import { Skeleton } from '@/components/ui';

/**
 * Обёртка над картографическим провайдером. Сейчас — Leaflet + растровые тайлы 2GIS (без ключей).
 * Чтобы перейти на векторную 2ГИС (MapGL): создать ./dgis/DgisMap.tsx с тем же MapProviderProps/MapHandle и поменять импорт ниже.
 */
const Provider = lazy(() => import('./leaflet/LeafletMap'));

export const MapView = forwardRef<MapHandle, MapProviderProps>(function MapView(props, ref) {
  return (
    <Suspense fallback={<Skeleton w="100%" h="100%" r={0} />}>
      <Provider ref={ref} {...props} />
    </Suspense>
  );
});

export type { MapHandle, MapMarker, MapProviderProps, LatLng } from './types';
