import { useEffect, useState } from 'react';
import { useCity, useCityPath } from '@/hooks/useCity';
import { api } from '@/api';
import { useT } from '@/i18n';
import { useFilters } from '@/hooks/useFilters';
import { useScrollHide } from '@/hooks/useScrollHide';
import { useAsync } from '@/hooks/useAsync';
import { Page } from '@/components/layout/Page';
import { Button, EmptyState, ErrorState, Icon, Input, Modal } from '@/components/ui';
import { FiltersPanel, SortSelect } from '@/components/filters/FiltersPanel';
import { FilterBar } from '@/components/filters/FilterBar';
import { ProviderCard, ProviderCardSkeleton } from '@/components/cards/ProviderCard';
import { activeCount, filtersQuery } from '@/lib/filters';
import s from './Catalog.module.css';

export default function Catalog() {
  const { t, plural } = useT();
  const { filters, update, reset } = useFilters();
  const cp = useCityPath();
  const { city } = useCity();
  const [q, setQ] = useState(filters.q ?? '');
  const [sheet, setSheet] = useState(false);
  const fabHidden = useScrollHide();

  useEffect(() => setQ(filters.q ?? ''), [filters.q]);
  useEffect(() => {
    const id = window.setTimeout(() => {
      if ((filters.q ?? '') !== q.trim()) update({ q: q.trim() || undefined });
    }, 350);
    return () => window.clearTimeout(id);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = useAsync(() => api.search.list({ ...filters, city }), [JSON.stringify(filters), city]);
  const items = res.data?.items ?? [];
  const n = activeCount(filters);
  const mapHref = cp('/map' + filtersQuery(filters));

  return (
    <Page sand>
      <div className="wrap">
        <div className={s.top}>
          <h1>{t('catalog.title')}</h1>
          <form className={s.searchRow} role="search" onSubmit={(e) => { e.preventDefault(); update({ q: q.trim() || undefined }); }}>
            <Input label={t('filters.searchPh')} hideLabel icon="search" placeholder={t('filters.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} type="search" enterKeyHint="search" />
            <Button to={mapHref} variant="dark" className={s.desktopOnly} leading={<Icon name="map" size={18} />}>
              {t('catalog.onMap')}
            </Button>
            <Button to={cp('/photo-search')} variant="secondary" className={s.photoBtn} leading={<Icon name="sparkles" size={18} />} aria-label={t('photo.cta')}>
              <span className={s.photoLbl}>{t('photo.cta')}</span>
            </Button>
          </form>
          <div className={s.mobileOnly}>
            <FilterBar value={filters} onChange={update} onOpen={() => setSheet(true)} />
          </div>
        </div>

        <div className={s.layout}>
          <aside className={s.sidebar} aria-label={t('filters.title')}>
            <div className={s.sideHead}>
              <h2>{t('filters.title')}</h2>
              {n > 0 && (
                <Button variant="link" onClick={reset}>
                  {t('common.reset')}
                </Button>
              )}
            </div>
            <FiltersPanel value={filters} onChange={update} idPrefix="side" />
          </aside>

          <section aria-labelledby="results-title" aria-busy={res.loading}>
            <div className={s.resultsHead}>
              <h2 id="results-title" className="sr-only">{t('catalog.results')}</h2>
              <p aria-live="polite">{res.loading ? t('common.loading') : t('catalog.found', { n: plural(res.data?.total ?? 0, 'plural.results') })}</p>
              <div className={s.desktopOnly}>
                <div className={s.sortBox}>
                  <SortSelect value={filters.sort} onChange={(sort) => update({ sort })} hideLabel id="sort-top" />
                </div>
              </div>
            </div>

            {res.error ? (
              <ErrorState message={res.error.detail} onRetry={res.reload} />
            ) : res.loading && !res.data ? (
              <div className={s.grid}>
                {Array.from({ length: 6 }, (_, i) => <ProviderCardSkeleton key={i} />)}
              </div>
            ) : items.length === 0 ? (
              <EmptyState title={t('catalog.emptyTitle')} text={t('catalog.emptyText')} actions={<Button variant="dark" onClick={reset}>{t('catalog.resetFilters')}</Button>} />
            ) : (
              <ul className={s.grid} style={{ opacity: res.loading ? 0.6 : 1, transition: 'opacity .2s' }}>
                {items.map((it) => (
                  <li key={it.id} style={{ display: 'flex' }}>
                    <ProviderCard item={it} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <Button to={mapHref} variant="dark" size="sm" className={`${s.mapFab} ${fabHidden ? s.fabHidden : ''}`} leading={<Icon name="map" size={18} />}>
        {t('catalog.onMap')}
      </Button>

      <Modal
        open={sheet}
        onClose={() => setSheet(false)}
        title={t('filters.title')}
        footer={
          <>
            <Button variant="ghost" onClick={reset}>{t('filters.reset')}</Button>
            <Button variant="dark" onClick={() => setSheet(false)}>{t('filters.show', { n: res.data?.total ?? 0 })}</Button>
          </>
        }
      >
        <FiltersPanel value={filters} onChange={update} showSort idPrefix="sheet" />
      </Modal>
    </Page>
  );
}
