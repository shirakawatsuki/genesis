import { useId } from 'react';
import { discountOf, type Promotion } from '@/api/remote/promotions';
import { useT } from '@/i18n';
import { formatDate, formatPrice } from '@/lib/format';
import s from './PromoPicker.module.css';

export function promoLabel(p: Pick<Promotion, 'discount_pct' | 'discount_fixed'>): string {
  return p.discount_pct ? `−${p.discount_pct}%` : `−${formatPrice(p.discount_fixed ?? 0)}`;
}

/** Выбор акции при записи: подходящие к услуге и дню визита; по умолчанию — самая выгодная. */
export function PromoPicker({ promos, total, value, onChange }: { promos: Promotion[]; total: number; value: string | null; onChange: (id: string | null) => void }) {
  const { t } = useT();
  const name = useId();
  return (
    <fieldset className={s.box}>
      <legend>{t('promo.pick')}</legend>
      {promos.map((p) => (
        <label key={p.id} className={s.row}>
          <input type="radio" name={name} checked={value === p.id} onChange={() => onChange(p.id)} />
          <span className={s.text}>
            <b>{p.title}</b>
            <small>{p.owner.kind === 'platform' ? 'Genesis · ' : ''}{t('promo.until', { date: formatDate(p.ends_on) })}{p.remaining !== null ? ` · ${t('promo.left', { n: p.remaining })}` : ''}</small>
          </span>
          <span className={s.badge}>{promoLabel(p)}<small>−{formatPrice(discountOf(p, total))}</small></span>
        </label>
      ))}
      <label className={s.row}>
        <input type="radio" name={name} checked={value === null} onChange={() => onChange(null)} />
        <span className={s.text}><b>{t('promo.none')}</b></span>
      </label>
    </fieldset>
  );
}
