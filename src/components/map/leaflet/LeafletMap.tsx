import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import '../map.css';
import type { MapHandle, MapMarker, MapProviderProps } from '../types';
import { categoryIconSvg } from '@/components/icons/categoryIcons';

import { DISTRICTS } from '@/data/districts';
import { useT, type TKey } from '@/i18n';
import { localize } from '@/lib/locale';
import { SCHEMATIC } from './schematic';

/**
 * Подложки по приоритету: 2GIS → CARTO Voyager → офлайн-схема улиц.
 * Переключаемся, если слой не отдал ни одного тайла (ошибка или таймаут).
 */
const BASEMAPS = [
  { id: '2gis', url: 'https://tile{s}.maps.2gis.com/tiles?x={x}&y={y}&z={z}&v=1', subdomains: '0123', maxZoom: 18, attribution: '&copy; <a href="https://2gis.kz" target="_blank" rel="noopener">2GIS</a>' },
  { id: 'carto', url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', subdomains: 'abcd', maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>' },
] as const;
const TILE_TIMEOUT_MS = 6000;

/** Офлайн-подложка: главные улицы, река и подписи районов */
function schematicLayer(t: (k: TKey) => string) {
  const g = L.layerGroup();
  for (const line of SCHEMATIC) {
    const river = line.kind === 'river';
    const w = line.kind === 'avenue' ? 5 : river ? 7 : 3.5;
    if (!river) L.polyline(line.path, { color: '#D3CBBC', weight: w + 2, interactive: false }).addTo(g);
    L.polyline(line.path, { color: river ? '#A9C6E8' : '#FFFFFF', weight: w, interactive: false, lineCap: 'round', lineJoin: 'round' }).addTo(g);
    const mid = line.path[Math.min(1, line.path.length - 1)];
    const label = document.createElement('span');
    label.textContent = localize(line.name);
    L.marker(mid, { icon: L.divIcon({ className: `gx-street ${line.kind}`, html: label.outerHTML, iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(g);
  }
  for (const d of DISTRICTS) {
    const label = document.createElement('span');
    label.textContent = t(`district.${d.id}` as TKey);
    L.marker(d.center, { icon: L.divIcon({ className: 'gx-district', html: label.outerHTML, iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(g);
  }
  return g;
}

function pinIcon(m: MapMarker, hl: boolean, sel: boolean) {
  const cls = ['gx-pin', m.variant === 'private' ? 'private' : '', hl ? 'hl' : '', sel ? 'sel' : ''].join(' ');
  const label = document.createElement('span');
  label.textContent = m.label;
  const html = `<div>${m.category ? categoryIconSvg(m.category, 14) : ''}${label.outerHTML}</div>`;
  return L.divIcon({ className: cls + (m.category ? ' withIcon' : ''), html, iconSize: [0, 0] });
}

/** Реализация карты на Leaflet + тайлы 2GIS (запасные — CARTO, затем офлайн-схема). Не используйте напрямую — только через <MapView>. */
const LeafletMap = forwardRef<MapHandle, MapProviderProps>(function LeafletMap(props, ref) {
  const { center, zoom, markers, selectedId, highlightedId, userLocation, cluster = true, interactive = true, fitOnChange, onMarkerClick, onMapClick, className, ariaLabel } = props;
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markerRefs = useRef(new Map<string, { marker: L.Marker; data: MapMarker }>());
  const meRef = useRef<L.Marker | null>(null);
  const { t } = useT();
  const tRef = useRef(t);
  tRef.current = t;
  const [offline, setOffline] = useState(false);
  const cb = useRef({ onMarkerClick, onMapClick });
  cb.current = { onMarkerClick, onMapClick };

  // init
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, {
      center,
      zoom,
      // явные границы зума: без тайлового слоя (офлайн-схема) maxZoom = Infinity и markercluster зацикливается
      minZoom: 3,
      maxZoom: 18,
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
    let timer = 0;
    let disposed = false;
    const applyBasemap = (i: number) => {
      window.clearTimeout(timer);
      const bm = BASEMAPS[i];
      if (!bm) {
        schematicLayer(tRef.current).addTo(m);
        // класс ставим напрямую: className этого div React не трогает после монтирования, а Leaflet добавляет свои классы
        m.getContainer().classList.add('offline');
        m.invalidateSize();
        setOffline(true);
        return;
      }
      const tl = L.tileLayer(bm.url, { attribution: bm.attribution, maxZoom: bm.maxZoom, subdomains: bm.subdomains });
      let loaded = false;
      let failed = false;
      const onLoad = () => {
        loaded = true;
        window.clearTimeout(timer);
      };
      // ошибок по тайлам много — переключаемся ровно один раз и вне обработчика событий Leaflet
      const next = () => {
        if (loaded || failed) return;
        failed = true;
        tl.off('tileload', onLoad);
        tl.off('tileerror', next);
        window.clearTimeout(timer);
        window.setTimeout(() => {
          if (disposed) return;
          m.removeLayer(tl);
          applyBasemap(i + 1);
        }, 0);
      };
      tl.on('tileload', onLoad);
      tl.on('tileerror', next);
      tl.addTo(m);
      timer = window.setTimeout(next, TILE_TIMEOUT_MS);
    };
    applyBasemap(0);
    m.on('click', () => cb.current.onMapClick?.());
    // подписи улиц офлайн-схемы — только при достаточном приближении, иначе они наезжают друг на друга
    const zoomClass = () => {
      el.current?.classList.toggle('gx-z13', m.getZoom() >= 13);
      el.current?.classList.toggle('gx-z14', m.getZoom() >= 14);
    };
    m.on('zoomend', zoomClass);
    zoomClass();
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
      disposed = true;
      window.clearTimeout(timer);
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

  // офлайн-подложка: честная подпись, что это схема, а не карта
  useEffect(() => {
    const m = map.current;
    if (!m || !offline || !interactive) return;
    const ctl = new L.Control({ position: 'bottomleft' });
    ctl.onAdd = () => {
      const div = L.DomUtil.create('div', 'gx-offline');
      div.setAttribute('role', 'note');
      div.textContent = t('map.offline');
      return div;
    };
    ctl.addTo(m);
    return () => {
      ctl.remove();
    };
  }, [offline, interactive, t]);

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
