import type { Category } from '@/types';
import { activeCount, type UiFilters } from '@/lib/filters';
import { useT, type TKey } from '@/i18n';
import { Chip, Icon } from '@/components/ui';
import { api } from '@/api';
import { CategoryIcon } from '@/components/icons';
import s from './filters.module.css';

/** Горизонтальная полоса быстрых фильтров (мобилка и карта) */
export function FilterBar({ value: f, onChange, onOpen, dark }: { value: UiFilters; onChange: (p: Partial<UiFilters>) => void; onOpen: () => void; dark?: boolean }) {
  const { t } = useT();
  const n = activeCount(f);
  return (
    <div className={s.bar}>
      <Chip dark={dark} onClick={onOpen} icon={<Icon name="filter" size={16} />} aria-haspopup="dialog">
        {t('filters.open')}
        {n > 0 && <span className={s.count}>{n}</span>}
      </Chip>
      <Chip dark={dark} selected={!!f.available_today} onClick={() => onChange({ available_today: f.available_today ? undefined : true })}>
        {t('filters.today')}
      </Chip>
      <Chip dark={dark} selected={f.kind === 'private'} onClick={() => onChange({ kind: f.kind === 'private' ? undefined : 'private' })}>
        {t('filters.kind.private')}
      </Chip>
      {api.meta.categories().map((c) => (
        <Chip dark={dark} key={c.id} selected={f.category === c.id} onClick={() => onChange({ category: f.category === c.id ? undefined : (c.id as Category) })} icon={<CategoryIcon category={c.id} size={16} />}>
          {t(`cat.${c.id}` as TKey)}
        </Chip>
      ))}
    </div>
  );
}
