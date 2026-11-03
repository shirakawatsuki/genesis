import L from 'leaflet';
import { DISTRICTS } from '@/data/districts';
import { localize } from '@/lib/locale';
import type { LatLng } from '../../types';
import { CITY_MAPS, type CityMap, type RoadClass } from './data';

/**
 * Офлайн-подложка в стиле городских карт: кварталы с сеткой улиц, проспекты по классам, реки, озёра,
 * парки, горы и подписи, которые появляются по мере приближения. Рисуется на canvas — плавно на телефоне.
 */

const C = {
  urban: '#E9E3D8',
  park: '#CFE5B8',
  parkEdge: '#BBD8A0',
  water: '#A8D2EF',
  waterEdge: '#93C2E6',
  minor: '#FBFAF7',
  street: '#FFFFFF',
  streetCase: '#D2C9BA',
  avenue: '#FFFFFF',
  avenueCase: '#BDB19E',
  highway: '#FFE2A0',
  highwayCase: '#E2B868',
  rail: '#B6AEA2',
  mountains: ['#E4E8D6', '#D4DCC3', '#C3CDAF', '#EEF1F3'],
};

// толщина линий растёт с приближением, как у тайловых карт
const scale = (z: number) => Math.pow(2, (z - 13) * 0.62);
const WIDTH: Record<RoadClass | 'minor', number> = { minor: 1.4, street: 3.4, avenue: 5.6, highway: 6.4 };

/** Сглаживание Чайкина: реки извиваются, парки и границы — без углов линейки */
function smooth(path: LatLng[], iterations: number, closed = false): LatLng[] {
  let pts = path;
  for (let k = 0; k < iterations; k++) {
    const out: LatLng[] = closed ? [] : [pts[0]];
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

function inside(p: LatLng, ring: LatLng[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i];
    const [yj, xj] = ring[j];
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function bounds(ring: LatLng[]) {
  const lats = ring.map((p) => p[0]);
  const lngs = ring.map((p) => p[1]);
  return { s: Math.min(...lats), n: Math.max(...lats), w: Math.min(...lngs), e: Math.max(...lngs) };
}

/** Сетка мелких улиц внутри застройки: обходит парки, воду и горы; шаг неровный, чтобы кварталы были разными */
function gridStreets(city: CityMap): { streets: LatLng[][]; rows: number[]; cols: number[]; ok: (p: LatLng) => boolean } {
  const b = bounds(city.urban);
  const blocked = [...city.parks.map((p) => p.ring), ...city.lakes.map((l) => l.ring), ...(city.mountains[0] ? [city.mountains[0]] : [])];
  const ok = (p: LatLng) => inside(p, city.urban) && !blocked.some((r) => inside(p, r));
  const out: LatLng[][] = [];
  const run = (pts: LatLng[]) => {
    let cur: LatLng[] = [];
    pts.forEach((p) => {
      if (ok(p)) cur.push(p);
      else {
        if (cur.length > 1) out.push(cur);
        cur = [];
      }
    });
    if (cur.length > 1) out.push(cur);
  };
  const [dLat, dLng] = city.grid;
  // детерминированный «шум» шага: ±35 %, одна и та же сетка при каждой загрузке
  const jitter = (i: number) => 0.65 + ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.7;
  let r = 0;
  const rows: number[] = [];
  const cols: number[] = [];
  for (let lat = b.s + dLat / 2; lat < b.n; lat += dLat * jitter(r++)) {
    rows.push(lat);
    const pts: LatLng[] = [];
    for (let lng = b.w; lng <= b.e; lng += dLng / 3) pts.push([lat, lng]);
    run(pts);
  }
  for (let lng = b.w + dLng / 2; lng < b.e; lng += dLng * jitter(r++ + 101)) {
    cols.push(lng);
    const pts: LatLng[] = [];
    for (let lat = b.s; lat <= b.n; lat += dLat / 3) pts.push([lat, lng]);
    run(pts);
  }
  return { streets: out, rows, cols, ok };
}

const rnd = (a: number, b: number) => ((Math.sin(a * 127.1 + b * 311.7) * 43758.5453) % 1 + 1) % 1;

/** Дома в кварталах видимой части карты: 2–6 зданий на квартал, иногда двор без застройки */
function buildingsIn(view: L.LatLngBounds, g: { rows: number[]; cols: number[]; ok: (p: LatLng) => boolean }, out: LatLng[][]) {
  const { rows, cols, ok } = g;
  for (let i = 0; i < rows.length - 1; i++) {
    const s = rows[i];
    const n = rows[i + 1];
    if (n < view.getSouth() || s > view.getNorth()) continue;
    for (let j = 0; j < cols.length - 1; j++) {
      const w = cols[j];
      const e = cols[j + 1];
      if (e < view.getWest() || w > view.getEast()) continue;
      if (!ok([(s + n) / 2, (w + e) / 2]) || rnd(i, j) < 0.08) continue;
      const nx = 2 + Math.floor(rnd(j, i) * 2);
      const ny = 1 + Math.floor(rnd(i + 7, j) * 3);
      const padLat = (n - s) * 0.14;
      const padLng = (e - w) * 0.12;
      const cw = (e - w - padLng * 2) / nx;
      const ch = (n - s - padLat * 2) / ny;
      for (let a = 0; a < nx; a++)
        for (let c = 0; c < ny; c++) {
          if (rnd(i * 13 + a, j * 7 + c) < 0.15) continue;
          const gx = cw * (0.08 + rnd(a + i, c + j) * 0.12);
          const gy = ch * (0.08 + rnd(c + i, a + j) * 0.14);
          const bw = w + padLng + cw * a + gx;
          const bs = s + padLat + ch * c + gy;
          out.push([[bs, bw], [bs + ch - gy * 2, bw], [bs + ch - gy * 2, bw + cw - gx * 2], [bs, bw + cw - gx * 2]]);
        }
    }
  }
}

/** Точка на линии по доле длины и угол линии на экране (в проекции Меркатора угол от масштаба не зависит) */
function along(map: L.Map, path: LatLng[], f: number): { at: LatLng; angle: number } {
  const pts = path.map((p) => map.project(p, 13));
  const seg = pts.slice(1).map((p, i) => p.distanceTo(pts[i]));
  let left = seg.reduce((a, b) => a + b, 0) * f;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) {
      const t = seg[i] ? Math.min(1, left / seg[i]) : 0;
      const a = pts[i];
      const b = pts[i + 1];
      const at = map.unproject(L.point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t), 13);
      let angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      if (angle > 90) angle -= 180;
      if (angle < -90) angle += 180;
      return { at: [at.lat, at.lng], angle };
    }
    left -= seg[i];
  }
  return { at: path[0], angle: 0 };
}

function label(g: L.LayerGroup, at: LatLng, text: string, cls: string, angle = 0) {
  const span = document.createElement('span');
  span.textContent = text;
  if (angle) span.style.setProperty('--a', `${angle.toFixed(1)}deg`);
  L.marker(at, { icon: L.divIcon({ className: `gx-lbl ${cls}`, html: span.outerHTML, iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(g);
}

const PLACE_ICON: Record<string, string> = { landmark: '◆', mall: '●', station: '▣', airport: '✈', peak: '▲' };

/** Подложка для карты; districtName — подпись района на языке интерфейса */
export function offlineBasemap(map: L.Map, districtName: (id: string) => string) {
  const g = L.layerGroup();
  const renderer = L.canvas({ padding: 0.6 });
  const styled: Array<{ layer: L.Path; width: number }> = [];
  const grids: Array<ReturnType<typeof gridStreets>> = [];
  const line = (path: LatLng[], color: string, width: number, extra: L.PolylineOptions = {}) => {
    const pl = L.polyline(path, { renderer, color, weight: width, lineCap: 'round', lineJoin: 'round', interactive: false, ...extra });
    styled.push({ layer: pl, width });
    pl.addTo(g);
  };
  const area = (ring: LatLng[], fill: string, edge?: string) =>
    L.polygon(ring, { renderer, stroke: !!edge, color: edge, weight: 1, fillColor: fill, fillOpacity: 1, interactive: false }).addTo(g);

  // город строится, когда его видно (обычно один из двух) — быстрее на телефоне
  const built = new Set<CityMap>();
  const buildCity = (raw: CityMap) => {
    built.add(raw);
    // все линии и контуры — сглаженные; сетка строится по сглаженным паркам и границам
    const city: CityMap = {
      ...raw,
      urban: smooth(raw.urban, 3, true),
      mountains: raw.mountains.map((m) => smooth(m, 3, true)),
      parks: raw.parks.map((p) => ({ ...p, ring: smooth(p.ring, 2, true) })),
      lakes: raw.lakes.map((l) => ({ ...l, ring: smooth(l.ring, 2, true) })),
      rivers: raw.rivers.map((r) => ({ ...r, path: smooth(r.path, 3) })),
      roads: raw.roads.map((r) => ({ ...r, path: r.path.length > 2 ? smooth(r.path, 2, r.path[0][0] === r.path[r.path.length - 1][0] && r.path[0][1] === r.path[r.path.length - 1][1]) : r.path })),
    };
    area(city.urban, C.urban);
    city.mountains.forEach((ring, i) => area(ring, C.mountains[Math.min(i, C.mountains.length - 1)]));
    city.parks.forEach((p) => area(p.ring, C.park, C.parkEdge));
    const grid = gridStreets(city);
    grids.push(grid);
    for (const s of grid.streets) line(s, C.minor, WIDTH.minor);
    for (const r of city.rivers) {
      line(r.path, C.waterEdge, r.width + 1.5);
      line(r.path, C.water, r.width);
    }
    city.lakes.forEach((l) => area(l.ring, C.water, C.waterEdge));
    for (const r of city.rail) {
      line(r, C.rail, 2.4);
      line(r, '#FFFFFF', 1.2, { dashArray: '6 6', lineCap: 'butt' });
    }
    // сначала обводки всех дорог, потом заливки — перекрёстки без «швов»
    const order: RoadClass[] = ['street', 'avenue', 'highway'];
    for (const cls of order) for (const r of city.roads.filter((x) => x.cls === cls)) line(r.path, cls === 'highway' ? C.highwayCase : cls === 'avenue' ? C.avenueCase : C.streetCase, WIDTH[cls] + 2);
    for (const cls of order) for (const r of city.roads.filter((x) => x.cls === cls)) line(r.path, cls === 'highway' ? C.highway : cls === 'avenue' ? C.avenue : C.street, WIDTH[cls]);

    // подписи
    // подписи вдоль улицы: чем ближе, тем чаще (уровни lv13 / lv14 / lv15)
    for (const r of city.roads) {
      if (!r.name) continue;
      const text = localize(r.name);
      const pts = r.path.map((p) => map.project(p, 13));
      const len = pts.slice(1).reduce((a, p, i) => a + p.distanceTo(pts[i]), 0);
      const placed: number[] = [];
      for (const [lv, step] of [[13, 520], [14, 260], [15, 130]] as const) {
        for (let d = step / 2; d < len; d += step) {
          if (placed.some((x) => Math.abs(x - d) < step * 0.45)) continue;
          placed.push(d);
          const { at, angle } = along(map, r.path, d / len);
          label(g, at, text, `road ${r.cls} lv${lv}`, angle);
        }
      }
    }
    for (const r of city.rivers) {
      if (!r.name) continue;
      const { at, angle } = along(map, r.path, 0.42);
      label(g, at, localize(r.name), 'water', angle);
    }
    const middle = (ring: LatLng[]): LatLng => {
      const b = bounds(ring);
      return [(b.n + b.s) / 2, (b.w + b.e) / 2];
    };
    city.lakes.forEach((l) => l.name && label(g, middle(l.ring), localize(l.name), 'water'));
    city.parks.forEach((p) => p.name && label(g, middle(p.ring), localize(p.name), 'park'));
    for (const p of city.places) label(g, p.at, `${PLACE_ICON[p.kind]} ${localize(p.name)}`, `place ${p.kind}`);
  };
  const buildVisible = () => {
    // у карты в скрытом блоке ещё нет размера и видимой области — тогда решаем по центру
    const raw0 = map.getBounds();
    const center = map.getCenter();
    const view = raw0.isValid() ? raw0.pad(0.5) : L.latLngBounds([center.lat - 0.15, center.lng - 0.2], [center.lat + 0.15, center.lng + 0.2]);
    for (const raw of CITY_MAPS) {
      if (built.has(raw)) continue;
      const b = bounds(raw.urban);
      if (view.intersects(L.latLngBounds([b.s, b.w], [b.n, b.e]))) {
        buildCity(raw);
        restyle();
      }
    }
  };
  // раньше обработчика домов: дома нового города рисуются по его же сетке
  map.on('moveend', buildVisible);
  for (const d of DISTRICTS) label(g, d.center, districtName(d.id), 'district');

  // дома — только при сильном приближении и только в видимой части (дёшево на телефоне)
  const houses = L.layerGroup().addTo(g);
  const drawHouses = () => {
    houses.clearLayers();
    if (map.getZoom() < 15) return;
    const view = map.getBounds().pad(0.2);
    const rings: LatLng[][] = [];
    for (const grid of grids) buildingsIn(view, grid, rings);
    for (const ring of rings) L.polygon(ring, { renderer, color: '#D2C8B6', weight: 0.8, fillColor: '#DED6C8', fillOpacity: 1, interactive: false }).addTo(houses);
  };
  map.on('moveend zoomend', drawHouses);

  function restyle() {
    const k = scale(map.getZoom());
    for (const { layer, width } of styled) layer.setStyle({ weight: Math.max(0.6, width * k) });
    const el = map.getContainer();
    for (let z = 11; z <= 16; z++) el.classList.toggle(`gx-z${z}`, map.getZoom() >= z);
  }
  map.on('zoomend', restyle);
  buildVisible();
  restyle();
  drawHouses();
  map.attributionControl?.addAttribution(localize({ ru: 'Схема Genesis', kk: 'Genesis сызбасы', en: 'Genesis schematic map' }));
  return g;
}
