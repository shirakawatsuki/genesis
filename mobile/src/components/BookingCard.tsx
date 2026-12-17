import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { api, ApiError, type Booking } from '@/lib/api';
import { useT, type Key } from '@/lib/i18n';
import { loc, parts, price, when } from '@/lib/format';
import { c } from '@/lib/theme';
import { B, Badge, Button, Card, Field, InlineError, P, Row } from './ui';

export function statusBadge(b: Booking, t: (k: Key) => string) {
  if (b.status === 'cancelled') return <Badge text={t(b.cancelled_by === 'master' ? 'status.cancelledMaster' : 'status.cancelled')} tone="danger" />;
  if (b.status === 'completed') return <Badge text={t('status.completed')} tone="success" />;
  if (b.status === 'no_show') return <Badge text={t('status.no_show')} tone="muted" />;
  if (b.awaiting_confirmation) return <Badge text={t('status.awaiting')} tone="warning" />;
  return <Badge text={t('status.confirmed')} tone="info" />;
}

/** Отмена с причиной: причину увидит другая сторона (клиент — мастер и наоборот) */
export function CancelBox({ b, label, reasonLabel, onDone }: { b: Booking; label: string; reasonLabel: string; onDone: (b: Booking, refunded: boolean) => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <Button title={label} variant="danger" small onPress={() => setOpen(true)} />;
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.cancel(b.id, reason.trim());
      onDone(r.booking, r.deposit_refunded);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail || t('common.offline') : t('common.error'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 10, width: '100%' }}>
      <Field label={reasonLabel} value={reason} onChangeText={setReason} maxLength={300} />
      <InlineError text={err} />
      <Row>
        <Button title={t('bookings.cancel')} variant="danger" small loading={busy} onPress={go} />
        <Button title={t('common.cancel')} variant="secondary" small onPress={() => setOpen(false)} />
      </Row>
    </View>
  );
}

/** Карточка записи: услуга, время, мастер/салон или клиент, цена со скидкой, статус и предоплата */
export function BookingCard({ b, business, children }: { b: Booking; business?: boolean; children?: ReactNode }) {
  const { t, lang } = useT();
  const pay =
    b.payment_status === 'pending'
      ? t('pay.pending', { amount: price(b.prepay_amount) })
      : b.payment_status === 'paid' || b.payment_status === 'kept'
        ? t('pay.paid', { amount: price(b.prepaid_amount) })
        : b.payment_status === 'refunded'
          ? t('pay.refunded')
          : '';
  return (
    <Card style={{ gap: 8, opacity: b.status === 'cancelled' ? 0.75 : 1 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <B style={{ fontSize: 17 }}>{business ? parts(b.starts_at).time + '–' + parts(b.ends_at).time : when(b.starts_at, lang)}</B>
        {statusBadge(b, t)}
      </Row>
      <B>{loc(b.service.name, lang)}</B>
      <P muted>{business ? `${b.client_name} · ${b.phone} · ${b.master.name}` : [b.master.name, b.salon?.name, b.salon?.address].filter(Boolean).join(' · ')}</P>
      <Row>
        {b.price_before && b.price_before > b.price ? <P muted style={{ textDecorationLine: 'line-through' }}>{price(b.price_before)}</P> : null}
        <B>{price(b.price)}</B>
        {b.discount > 0 && <P style={{ color: c.success, fontSize: 13 }}>{t('bookings.discount', { amount: price(b.discount) })}</P>}
      </Row>
      {pay ? <P muted style={{ fontSize: 13, color: b.payment_status === 'pending' ? c.warning : c.muted }}>{pay}</P> : null}
      {b.comment ? <P muted style={{ fontSize: 13 }}>«{b.comment}»</P> : null}
      {b.status === 'cancelled' && b.cancel_reason ? <P muted style={{ fontSize: 13 }}>— «{b.cancel_reason}»</P> : null}
      {children ? <Row style={{ marginTop: 4 }}>{children}</Row> : null}
    </Card>
  );
}
