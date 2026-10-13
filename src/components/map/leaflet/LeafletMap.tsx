import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import '../map.css';
import type { MapHandle, MapMarker, MapProviderProps } from '../types';
import { categoryIconSvg } from '@/components/icons/categoryIcons';

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function pinIcon(m: MapMarker, hl: boolean, sel: boolean) {
  const cls = ['gx-pin', m.variant === 'private' ? 'private' : '', hl ? 'hl' : '', sel ? 'sel' : ''].join(' ');
  const label = document.createElement('span');
  label.textContent = m.label;
  const html = `<div>${m.category ? categoryIconSvg(m.category, 14) : ''}${label.outerHTML}</div>`;
  return L.divIcon({ className: cls + (m.category ? ' withIcon' : ''), html, iconSize: [0, 0] });
}

/** Реализация карты на Leaflet + OpenStreetMap. Не используйте напрямую — только через <MapView>. */
const LeafletMap = forwardRef<MapHandle, MapProviderProps>(function LeafletMap(props, ref) {
  const { center, zoom, markers, selectedId, highlightedId, userLocation, cluster = true, interactive = true, fitOnChange, onMarkerClick, onMapClick, className, ariaLabel } = props;
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markerRefs = useRef(new Map<string, { marker: L.Marker; data: MapMarker }>());
  const meRef = useRef<L.Marker | null>(null);
  const cb = useRef({ onMarkerClick, onMapClick });
  cb.current = { onMarkerClick, onMapClick };

  // init
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, {
      center,
      zoom,
      zoomControl: false,
      attributionControl: true,
      dragging: interactive,
      scrollWheelZoom: interactive,
      doubleClickZoom: interactive,
      touchZoom: interactive,
      keyboard: interactive,
      boxZoom: interactive,
    });
    if (interactive) L.control.zoom({ position: 'bottomright' }).addTo(m);
    L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19, subdomains: 'abc' }).addTo(m);
    m.on('click', () => cb.current.onMapClick?.());
    map.current = m;
    layer.current = cluster
      ? L.markerClusterGroup({
          showCoverageOnHover: false,
          maxClusterRadius: 48,
          spiderfyOnMaxZoom: true,
          iconCreateFunction: (c) => L.divIcon({ className: 'gx-cluster', html: `<div>${c.getChildCount()}</div>`, iconSize: [44, 44] }),
        })
      : L.layerGroup();
    layer.current.addTo(m);
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
      layer.current = null;
      markerRefs.current.clear();
      meRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // markers
  const idsKey = markers.map((m) => m.id).join(',');
  useEffect(() => {
    const lg = layer.current;
    const m = map.current;
    if (!lg || !m) return;
    lg.clearLayers();
    markerRefs.current.clear();
    for (const d of markers) {
      const mk = L.marker([d.lat, d.lng], { icon: pinIcon(d, false, false), title: d.title, alt: d.title, keyboard: interactive, riseOnHover: true });
      mk.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        cb.current.onMarkerClick?.(d.id);
      });
      lg.addLayer(mk);
      markerRefs.current.set(d.id, { marker: mk, data: d });
    }
    if (fitOnChange && markers.length) {
      const b = L.latLngBounds(markers.map((x) => [x.lat, x.lng] as [number, number]));
      m.fitBounds(b, { padding: [60, 60], maxZoom: 14 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  // highlight / selection
  useEffect(() => {
    markerRefs.current.forEach(({ marker, data }, id) => {
      const hl = id === highlightedId;
      const sel = id === selectedId;
      marker.setIcon(pinIcon(data, hl, sel));
      marker.setZIndexOffset(sel ? 2000 : hl ? 1000 : 0);
    });
    const lg = layer.current as L.MarkerClusterGroup | null;
    const target = (selectedId && markerRefs.current.get(selectedId)) || null;
    if (target && lg && 'zoomToShowLayer' in lg) {
      const parent = lg.getVisibleParent(target.marker);
      if (parent && parent !== target.marker) lg.zoomToShowLayer(target.marker);
    }
  }, [highlightedId, selectedId, idsKey]);

  // user location
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    meRef.current?.remove();
    meRef.current = null;
    if (userLocation) {
      meRef.current = L.marker(userLocation, { icon: L.divIcon({ className: 'gx-me', html: '<div></div>', iconSize: [0, 0] }), keyboard: false, interactive: false }).addTo(m);
    }
  }, [userLocation?.[0], userLocation?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    flyTo: (c, z) => map.current?.flyTo(c, z ?? map.current.getZoom(), { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.8 }),
    fitTo: (pts) => {
      if (!map.current || !pts.length) return;
      map.current.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 14 });
    },
  }));

  return <div ref={el} className={`gx-map ${className ?? ''}`} role="region" aria-label={ariaLabel} />;
});

export default LeafletMap;
