import type { Category, District, SortKey } from '@/types';

import { useT, type TKey } from '@/i18n';
import { Chip, Select, Switch } from '@/components/ui';
import { api } from '@/api';
import { useCity } from '@/hooks/useCity';
import { CategoryIcon } from '@/components/icons';
import { nextDays } from '@/lib/dates';
import { formatDayLabel, formatNumber, formatPrice } from '@/lib/format';
import { PRICE_RANGES, type UiFilters } from '@/lib/filters';
import s from './filters.module.css';

interface Props {
  value: UiFilters;
  onChange: (patch: Partial<UiFilters>) => void;
  showSort?: boolean;
  showDate?: boolean;
  idPrefix?: string;
}

export const SORT_KEYS: SortKey[] = ['rating', 'nearest_slot', 'price_asc', 'price_desc', 'reviews'];

export function FiltersPanel({ value: f, onChange, showSort, showDate = true, idPrefix = 'f' }: Props) {
  const { t } = useT();
  const cats = api.meta.categories();
  const { city } = useCity();
  const districts = api.meta.districts(city);

  return (
    <div className={s.panel}>
      <div className={s.group} role="group" aria-labelledby={`${idPrefix}-kind`}>
        <span className={s.legend} id={`${idPrefix}-kind`}>{t('filters.kind')}</span>
        <div className={s.seg}>
          {([undefined, 'salon', 'private'] as const).map((k) => (
            <button key={k ?? 'all'} type="button" aria-pressed={f.kind === k} onClick={() => onChange({ kind: k })}>
              {t(k ? (`filters.kind.${k}` as TKey) : 'filters.kind.all')}
            </button>
          ))}
        </div>
      </div>

      <Switch checked={!!f.available_today} onChange={(v) => onChange({ available_today: v || undefined })} label={t('filters.today')} />

      <fieldset className={s.group}>
        <legend>{t('filters.category')}</legend>
        <div className={s.chips}>
          {cats.map((c) => (
            <Chip key={c.id} selected={f.category === c.id} onClick={() => onChange({ category: f.category === c.id ? undefined : (c.id as Category) })} icon={<CategoryIcon category={c.id} size={16} />}>
              {t(`cat.${c.id}` as TKey)}
            </Chip>
          ))}
        </div>
      </fieldset>

      <Select label={t('filters.district')} id={`${idPrefix}-district`} value={f.district ?? ''} onChange={(e) => onChange({ district: (e.target.value || undefined) as District | undefined })}>
        <option value="">{t('home.search.anyDistrict')}</option>
        {districts.map((d) => (
          <option key={d.id} value={d.id}>
            {t(`district.${d.id}` as TKey)}
          </option>
        ))}
      </Select>

      {showDate && (
        <Select label={t('filters.date')} id={`${idPrefix}-date`} value={f.date ?? ''} onChange={(e) => onChange({ date: e.target.value || undefined })}>
          <option value="">{t('home.search.anyDate')}</option>
          {nextDays(7).map((d) => (
            <option key={d} value={d}>
              {formatDayLabel(d, t)}
            </option>
          ))}
        </Select>
      )}

      <fieldset className={s.group}>
        <legend>{t('filters.price')}</legend>
        <div className={s.chips}>
          {PRICE_RANGES.map((r) => {
            const on = f.price_min === r.min && f.price_max === r.max;
            const label = r.min && r.max
              ? `${formatNumber(r.min)}–${formatPrice(r.max)}`
              : r.max ? t('filters.price.upTo', { price: formatPrice(r.max) }) : t('card.priceFrom', { price: formatPrice(r.min!) });
            return (
              <Chip key={r.id} selected={on} onClick={() => onChange(on ? { price_min: undefined, price_max: undefined } : { price_min: r.min, price_max: r.max })}>
                {label}
              </Chip>
            );
          })}
        </div>
      </fieldset>

      <fieldset className={s.group}>
        <legend>{t('filters.rating')}</legend>
        <div className={s.chips}>
          {[undefined, 4.5, 4.8].map((r) => (
            <Chip key={r ?? 0} selected={f.rating_min === r} onClick={() => onChange({ rating_min: r })}>
              {r ? `★ ${r}+` : t('filters.rating.any')}
            </Chip>
          ))}
        </div>
      </fieldset>

      {showSort && <SortSelect value={f.sort} onChange={(sort) => onChange({ sort })} id={`${idPrefix}-sort`} />}
    </div>
  );
}

export function SortSelect({ value, onChange, id = 'sort', hideLabel }: { value?: SortKey; onChange: (v: SortKey | undefined) => void; id?: string; hideLabel?: boolean }) {
  const { t } = useT();
  return (
    <Select label={t('filters.sort')} hideLabel={hideLabel} id={id} value={value ?? 'rating'} onChange={(e) => onChange(e.target.value === 'rating' ? undefined : (e.target.value as SortKey))}>
      {SORT_KEYS.map((k) => (
        <option key={k} value={k}>
          {t(`filters.sort.${k}` as TKey)}
        </option>
      ))}
    </Select>
  );
}
