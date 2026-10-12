import { useCallback, useState } from 'react';
import type { LatLng } from '@/components/map/MapView';

export type GeoError = 'denied' | 'unavailable' | 'timeout' | 'unsupported' | 'far';
/** Радиус, в котором считаем, что пользователь «в Алматы» */
const ALMATY: LatLng = [43.2389, 76.9286];
const MAX_KM = 45;

function km(a: LatLng, b: LatLng) {
  const dx = (a[1] - b[1]) * 111 * Math.cos((a[0] * Math.PI) / 180);
  const dy = (a[0] - b[0]) * 111;
  return Math.sqrt(dx * dx + dy * dy);
}

export function useGeolocation() {
  const [pos, setPos] = useState<LatLng | null>(null);
  const [error, setError] = useState<GeoError | null>(null);
  const [loading, setLoading] = useState(false);

  const request = useCallback((): Promise<LatLng | null> => {
    setError(null);
    if (!('geolocation' in navigator)) {
      setError('unsupported');
      return Promise.resolve(null);
    }
    setLoading(true);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (p) => {
          setLoading(false);
          const ll: LatLng = [p.coords.latitude, p.coords.longitude];
          if (km(ll, ALMATY) > MAX_KM) {
            setError('far');
            setPos(null);
            resolve(null);
            return;
          }
          setPos(ll);
          resolve(ll);
        },
        (e) => {
          setLoading(false);
          setError(e.code === e.PERMISSION_DENIED ? 'denied' : e.code === e.TIMEOUT ? 'timeout' : 'unavailable');
          setPos(null);
          resolve(null);
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
      );
    });
  }, []);

  const clear = useCallback(() => {
    setPos(null);
    setError(null);
  }, []);

  return { pos, error, loading, request, clear };
}
