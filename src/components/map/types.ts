/**
 * Провайдеро-независимый контракт карты. Страницы работают только с ним,
 * поэтому Leaflet можно заменить на векторную 2ГИС (MapGL) — достаточно написать ещё одну реализацию MapProviderProps.
 */
export type LatLng = [number, number];

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  /** короткая подпись на метке, напр. рейтинг "4.9" */
  label: string;
  /** полное название — для title/aria */
  title: string;
  variant: 'salon' | 'private';
  /** основная категория — иконка на метке */
  category?: import('@/types').Category;
}

export interface MapProviderProps {
  center: LatLng;
  zoom: number;
  markers: MapMarker[];
  selectedId?: string | null;
  highlightedId?: string | null;
  userLocation?: LatLng | null;
  /** объединять близкие метки в кластеры */
  cluster?: boolean;
  interactive?: boolean;
  /** при изменении набора меток — подогнать масштаб */
  fitOnChange?: boolean;
  onMarkerClick?: (id: string) => void;
  onMapClick?: () => void;
  className?: string;
  ariaLabel: string;
}

export interface MapHandle {
  flyTo: (center: LatLng, zoom?: number) => void;
  fitTo: (points: LatLng[]) => void;
}
