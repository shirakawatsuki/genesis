import L from 'leaflet';

/**
 * Колёсико и тачпад на компьютере, как в привычных картах:
 * - свайп двумя пальцами по тачпаду двигает карту;
 * - щипок на тачпаде (браузер шлёт wheel с ctrlKey) и колёсико мыши меняют масштаб у курсора.
 * Стандартный scrollWheelZoom Leaflet любой wheel считает зумом, поэтому тачпадом карту было не сдвинуть.
 * Сенсорные экраны сюда не попадают — там wheel не приходит, работают dragging/touchZoom Leaflet.
 */
export function attachWheel(m: L.Map): () => void {
  const el = m.getContainer();
  let pinch = 0; // накопленный щипок, px
  let lastWheel = 0; // когда был последний шаг зума колёсиком
  let trackpadUntil = 0; // «липкий» режим тачпада внутри одного жеста

  const zoomAt = (e: WheelEvent, dir: 1 | -1) => {
    const z = m.getZoom() + dir;
    if (z < m.getMinZoom() || z > m.getMaxZoom()) return;
    m.setZoomAround(m.mouseEventToContainerPoint(e), z);
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const now = performance.now();
    // строки/страницы (Firefox с мышью) — всегда колёсико мыши
    const px = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1;
    const dx = e.deltaX * px;
    const dy = e.deltaY * px;

    if (e.ctrlKey) {
      // щипок: копим, шаг зума на каждые ~60 px
      pinch += dy;
      if (Math.abs(pinch) >= 60) {
        zoomAt(e, pinch > 0 ? -1 : 1);
        pinch = 0;
      }
      return;
    }

    // тачпад: есть горизонтальная составляющая, дробные или мелкие шаги, либо продолжение жеста
    const looksTrackpad = e.deltaMode === 0 && (dx !== 0 || !Number.isInteger(dy) || Math.abs(dy) < 50);
    if (looksTrackpad || now < trackpadUntil) {
      trackpadUntil = now + 200;
      m.panBy([dx, dy], { animate: false });
      return;
    }

    // колёсико мыши: один щелчок — один уровень, без пулемёта при быстрой прокрутке
    if (now - lastWheel < 180 || dy === 0) return;
    lastWheel = now;
    zoomAt(e, dy > 0 ? -1 : 1);
  };

  el.addEventListener('wheel', onWheel, { passive: false });
  return () => el.removeEventListener('wheel', onWheel);
}
