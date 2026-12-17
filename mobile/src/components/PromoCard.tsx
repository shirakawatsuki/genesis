import { View } from 'react-native';
import type { Promotion } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { dayLabel, price } from '@/lib/format';
import { c } from '@/lib/theme';
import { B, Card, P } from './ui';

const WD = { ru: ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'], kk: ['дс', 'сс', 'ср', 'бс', 'жм', 'сб', 'жс'], en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] };

export function promoValue(p: Promotion): string {
  return p.discount_pct ? `${p.discount_pct}%` : price(p.discount_fixed ?? 0);
}

/** Акция: скидка, кто проводит, срок и дни недели (weekdays: 1 — понедельник … 7 — воскресенье) */
export function PromoCard({ p, onPress, width }: { p: Promotion; onPress?: () => void; width?: number }) {
  const { t, lang } = useT();
  return (
    <Card onPress={onPress} style={{ width, borderColor: 'rgba(124,92,255,0.45)' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <B style={{ flex: 1 }}>{p.title}</B>
        <B style={{ color: '#C9BCFF' }}>{t('promo.off', { value: promoValue(p) })}</B>
      </View>
      <P muted numberOfLines={1}>{p.owner.name}</P>
      <P muted style={{ fontSize: 13, color: c.muted }}>
        {[t('promo.until', { date: dayLabel(p.ends_on, lang) }), p.weekdays.length ? t('promo.days', { days: p.weekdays.map((d) => WD[lang][d - 1]).join(', ') }) : '', p.remaining != null ? t('promo.left', { n: p.remaining }) : '']
          .filter(Boolean)
          .join(' · ')}
      </P>
    </Card>
  );
}
