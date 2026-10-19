import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useCity, useCityPath } from '@/hooks/useCity';
import { Link } from 'react-router-dom';
import { api } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useFilters } from '@/hooks/useFilters';
import { useAsync } from '@/hooks/useAsync';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useBackClose } from '@/hooks/useAppHistory';
import { MapView, type MapHandle, type MapMarker } from '@/components/map/MapView';
import { Button, EmptyState, ErrorState, Icon, Modal, PhotoBox, Rating, useToast } from '@/components/ui';
import { FilterBar } from '@/components/filters/FilterBar';
import { FiltersPanel } from '@/components/filters/FiltersPanel';
import { ProviderCard, ProviderCardSkeleton, providerBookHref, providerHref } from '@/components/cards/ProviderCard';
import { TwoGisLinks } from '@/components/cards/TwoGisLinks';
import { SlotChip } from '@/components/cards/SlotChip';
import { filtersQuery } from '@/lib/filters';
import type { SearchItem } from '@/types';
import s from './MapPage.module.css';

type SheetState = 'peek' | 'half' | 'full';
/** свёрнутая шторка: полоска-ручка и «25 вариантов на карте» */
const PEEK = 64;

/** Высоты шторки считаются от области карты (между шапкой и нижним меню), а не от окна */
function sheetPx(state: SheetState, areaH: number) {
  const h = areaH || window.innerHeight - 120;
  if (state === 'peek') return PEEK;
  if (state === 'half') return Math.round(h * 0.5);
  return Math.max(PEEK, h - 8);
}

export default function MapPage() {
  const { t, plural } = useT();
  const toast = useToast();
  const isMobile = useIsMobile();
  const { filters, update, reset } = useFilters();
  const cp = useCityPath();
  const { city } = useCity();
  const geo = useGeolocation();
  const mapRef = useRef<MapHandle>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState>('peek');
  const [dragH, setDragH] = useState<number | null>(null);
  const drag = useRef<{ y: number; h: number } | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [areaH, setAreaH] = useState(0);
  useEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAreaH(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // жест «назад» сначала сворачивает раскрытую шторку
  useBackClose(isMobile && sheet !== 'peek', () => setSheet('peek'));

  const near = geo.pos;
  const res = useAsync(
    () => api.search.list({ ...filters, city, near_lat: near?.[0], near_lng: near?.[1] }),
    [JSON.stringify(filters), city, near?.[0], near?.[1]],
  );
  const items = useMemo(() => res.data?.items ?? [], [res.data]);
  const markers: MapMarker[] = useMemo(
    () => items.map((i) => ({ id: i.id, lat: i.lat, lng: i.lng, label: i.rating.toFixed(1), title: i.name, variant: i.kind, category: (filters.category && i.categories.includes(filters.category) ? filters.category : i.categories[0]) })),
    [items, filters.category],
  );
  const sel = items.find((i) => i.id === selected) ?? null;

  useEffect(() => {
    if (selected && !items.some((i) => i.id === selected)) setSelected(null);
  }, [items, selected]);

  const onNearMe = useCallback(async () => {
    const ll = await geo.request(api.meta.cityCenter(city), api.meta.city(city).radius_km);
    if (ll) {
      mapRef.current?.flyTo(ll, 14);
      setNotice(null);
      toast.show(t('map.geo.ok'), 'success');
    } else {
      mapRef.current?.flyTo(api.meta.cityCenter(city), 12);
    }
  }, [geo, t, toast, city]);

  // при смене города — сброс «рядом со мной» и выбора, карта перелетает в новый центр
  const { clear: clearGeo } = geo;
  useEffect(() => {
    clearGeo();
    setSelected(null);
    setNotice(null);
    mapRef.current?.flyTo(api.meta.cityCenter(city), 12);
  }, [city, clearGeo]);

  useEffect(() => {
    if (geo.error) setNotice(t(`map.geo.${geo.error}` as TKey));
  }, [geo.error, t]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 7000);
    return () => window.clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    if (isMobile && sheet !== 'peek') setSelected(null);
  }, [sheet, isMobile]);

  const onMarkerClick = useCallback(
    (id: string) => {
      setSelected(id);
      if (isMobile) setSheet('peek');
      if (!isMobile) document.getElementById(`map-item-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    },
    [isMobile],
  );

  // bottom sheet drag
  const onPointerDown = (e: RPointerEvent) => {
    drag.current = { y: e.clientY, h: sheetPx(sheet, areaH) };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: RPointerEvent) => {
    if (!drag.current) return;
    const h = Math.min(sheetPx('full', areaH), Math.max(PEEK, drag.current.h + (drag.current.y - e.clientY)));
    setDragH(h);
  };
  const onPointerUp = (e: RPointerEvent) => {
    if (!drag.current) return;
    const moved = Math.abs(drag.current.y - e.clientY);
    const h = dragH ?? drag.current.h;
    drag.current = null;
    setDragH(null);
    if (moved < 6) {
      setSheet((st) => (st === 'peek' ? 'half' : st === 'half' ? 'full' : 'peek'));
      return;
    }
    const opts: SheetState[] = ['peek', 'half', 'full'];
    setSheet(opts.reduce((best, o) => (Math.abs(sheetPx(o, areaH) - h) < Math.abs(sheetPx(best, areaH) - h) ? o : best), 'peek' as SheetState));
  };
  const sheetHeight = dragH ?? (isMobile ? sheetPx(sheet, areaH) : PEEK);

  const count = res.data?.total ?? 0;
  const listBody = (idPrefix: string) =>
    res.error ? (
      <ErrorState message={res.error.detail} onRetry={res.reload} />
    ) : res.loading && !res.data ? (
      Array.from({ length: 4 }, (_, i) => <ProviderCardSkeleton key={i} compact />)
    ) : items.length === 0 ? (
      <EmptyState icon="map" title={t('map.emptyTitle')} text={t('map.emptyText')} actions={<Button variant="dark" onClick={reset}>{t('catalog.resetFilters')}</Button>} />
    ) : (
      items.map((it) => (
        <li key={it.id} id={`${idPrefix}-${it.id}`}>
          <ProviderCard item={it} compact highlight={it.id === hovered || it.id === selected} onHover={setHovered} />
        </li>
      ))
    );

  return (
    <div ref={pageRef} className={s.page} style={{ ['--sheet-h' as string]: `${sheetHeight}px` }}>
      <h1 className="sr-only">{t('map.title')}</h1>

      <aside className={s.list} aria-label={t('catalog.results')}>
        <div className={s.listHead}>
          <h2>{t('map.title')}</h2>
          <FilterBar value={filters} onChange={update} onOpen={() => setFiltersOpen(true)} />
          <div className={s.listHeadRow}>
            <p aria-live="polite">{res.loading ? t('common.loading') : t('map.places', { n: plural(count, 'plural.results') })}</p>
            <Button variant="link" to={cp('/catalog' + filtersQuery(filters))}>
              {t('map.list')}
            </Button>
          </div>
        </div>
        <ul className={s.scroll}>{!isMobile && listBody('map-item')}</ul>
      </aside>

      <div className={s.mapCol}>
        <MapView
          ref={mapRef}
          center={api.meta.cityCenter(city)}
          zoom={12}
          markers={markers}
          selectedId={selected}
          highlightedId={hovered}
          userLocation={near}
          cluster
          fitOnChange={!near}
          onMarkerClick={onMarkerClick}
          onMapClick={() => setSelected(null)}
          ariaLabel={t('map.aria')}
        />

        <div className={s.mobileBar}>
          <FilterBar value={filters} onChange={update} onOpen={() => setFiltersOpen(true)} />
        </div>

        <div className={s.overlayTop}>
          <Button variant={near ? 'primary' : 'secondary'} className={s.geoBtn} onClick={onNearMe} loading={geo.loading} leading={<Icon name="locate" size={18} />} aria-pressed={!!near}>
            {near ? t('map.nearActive') : t('map.near')}
          </Button>
        </div>

        {notice && (
          <div className={s.notice} role="status">
            <Icon name="info" size={18} />
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label={t('common.close')}>
              <Icon name="x" size={16} />
            </button>
          </div>
        )}

        {sel && (
          <div className={s.selected}>
            <MapCard item={sel} onClose={() => setSelected(null)} />
          </div>
        )}
      </div>

      {isMobile && (
        <section className={`${s.sheet} ${dragH !== null ? s.dragging : ''}`} aria-label={t('catalog.results')}>
          <button
            type="button"
            className={s.handle}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSheet((st) => (st === 'full' ? 'peek' : st === 'peek' ? 'half' : 'full'));
              }
            }}
            aria-expanded={sheet !== 'peek'}
            aria-label={sheet === 'full' ? t('map.sheet.collapse') : t('map.sheet.expand')}
          >
            <span aria-live="polite">{res.loading ? t('common.loading') : t('map.places', { n: plural(count, 'plural.results') })}</span>
          </button>
          <ul className={s.sheetScroll}>{listBody('sheet-item')}</ul>
        </section>
      )}

      <Modal
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t('filters.title')}
        footer={
          <>
            <Button variant="ghost" onClick={reset}>{t('filters.reset')}</Button>
            <Button variant="dark" onClick={() => setFiltersOpen(false)}>{t('filters.show', { n: count })}</Button>
          </>
        }
      >
        <FiltersPanel value={filters} onChange={update} showSort idPrefix="mapf" />
      </Modal>
    </div>
  );
}

function MapCard({ item, onClose }: { item: SearchItem; onClose: () => void }) {
  const { t } = useT();
  const photo = item.salon?.photos[0] ?? item.master?.portfolio[0];
  return (
    <article className={s.mcard} aria-labelledby={`mc-${item.id}`}>
      <PhotoBox name={item.name} photo={photo} height="100%" cover={{ theme: item.categories[0], seed: item.id }} hideCaption />
      <div className={s.mbody}>
        <h2 id={`mc-${item.id}`}>
          <Link to={providerHref(item)}>{item.name}</Link>
        </h2>
        <Rating value={item.rating} count={item.reviews_count} />
        <span className={s.maddr}>
          <Icon name="pin" size={14} /> {t(`district.${item.district}` as TKey)}, {item.address}
        </span>
        <div><SlotChip slot={item.nearest_slot} bookHref={providerBookHref(item)} /></div>
        <TwoGisLinks city={item.city} lat={item.lat} lng={item.lng} name={item.name} />
        <div className={s.mbtns}>
          <Button size="sm" variant="secondary" to={providerHref(item)}>{t('common.more')}</Button>
          <Button size="sm" to={providerBookHref(item)}>{t('card.book')}</Button>
        </div>
        <button type="button" className={s.mclose} onClick={onClose} aria-label={t('map.card.close')}>
          <Icon name="x" size={18} />
        </button>
      </div>
    </article>
  );
}
