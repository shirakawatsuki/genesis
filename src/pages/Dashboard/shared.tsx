import { useState } from 'react';
import { localize as l } from '@/lib/locale';
import { api, toApiError } from '@/api';
import { useT, type TKey } from '@/i18n';
import { Badge, Button, Modal, InlineError, useToast, type BadgeTone } from '@/components/ui';
import { isoToMs } from '@/lib/dates';
import { formatPrice, formatSlot, formatTime, formatDuration } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import type { BookingExpanded, BookingStatus } from '@/types';

export type UiStatus = BookingStatus | 'awaiting';

/** Подтверждённая запись, время которой уже прошло, ждёт отметки «пришёл / не пришёл» */
export function uiStatus(b: BookingExpanded, now = Date.now()): UiStatus {
  if (b.status === 'confirmed' && isoToMs(b.ends_at) <= now) return 'awaiting';
  return b.status;
}

const TONE: Record<UiStatus, BadgeTone> = { confirmed: 'accent', awaiting: 'warning', completed: 'success', cancelled: 'neutral', no_show: 'danger' };

export function StatusBadge({ b }: { b: BookingExpanded }) {
  const { t } = useT();
  const st = uiStatus(b);
  return <Badge tone={TONE[st]} dot>{t(`dash.status.${st}` as TKey)}</Badge>;
}

/** Кнопки смены статуса. onChange получает обновлённую запись. */
export function BookingActions({ b, onChange, compact }: { b: BookingExpanded; onChange: (b: BookingExpanded) => void; compact?: boolean }) {
  const { t } = useT();
  const toast = useToast();
  const [busy, setBusy] = useState<BookingStatus | null>(null);
  const st = uiStatus(b);
  const started = isoToMs(b.starts_at) <= Date.now();

  const set = async (status: BookingStatus) => {
    setBusy(status);
    try {
      const nb = await api.bookings.setStatus(b.id, status);
      onChange(nb);
      toast.show(t('dash.marked', { status: t(`dash.status.${uiStatus(nb)}` as TKey) }), 'success');
    } catch (e) {
      toast.show(toApiError(e).detail, 'error');
    } finally {
      setBusy(null);
    }
  };

  const size = compact ? 'sm' : 'sm';
  if (st === 'completed' || st === 'no_show' || st === 'cancelled') {
    return <Button size={size} variant="ghost" onClick={() => set('confirmed')} loading={busy === 'confirmed'}>{t('dash.undo')}</Button>;
  }
  return (
    <>
      {started && <Button size={size} variant="dark" onClick={() => set('completed')} loading={busy === 'completed'}>{t('dash.markDone')}</Button>}
      {started && <Button size={size} variant="danger" onClick={() => set('no_show')} loading={busy === 'no_show'}>{t('dash.markNoShow')}</Button>}
      {!started && <Button size={size} variant="secondary" onClick={() => set('cancelled')} loading={busy === 'cancelled'}>{t('dash.markCancel')}</Button>}
    </>
  );
}

export function BookingModal({ b, onClose, onChange }: { b: BookingExpanded | null; onClose: () => void; onChange: (b: BookingExpanded) => void }) {
  const { t } = useT();
  return (
    <Modal open={!!b} onClose={onClose} title={b ? `${formatTime(b.starts_at)} · ${b.client_name}` : ''} footer={b ? <BookingActions b={b} onChange={(nb) => { onChange(nb); onClose(); }} /> : undefined}>
      {b && (
        <div style={{ display: 'grid', gap: 10, fontSize: 14.5 }}>
          <div><StatusBadge b={b} /></div>
          <p><b>{l(b.service.name)}</b> · {formatDuration(b.service.duration_min, t)}</p>
          <p className="muted">{formatSlot(b.starts_at, t)} — {formatTime(b.ends_at)} · {b.master.name}</p>
          <p><a href={`tel:${b.phone}`} style={{ color: 'var(--accent-dark)', fontWeight: 700 }}>{displayPhone(b.phone)}</a></p>
          <p>{formatPrice(b.price)}{b.payment_status === 'paid' || b.payment_status === 'kept' ? ` · ${t('dash.prepaid', { amount: formatPrice(b.prepaid_amount) })}` : b.payment_status === 'pending' ? ` · ${t('dash.prepayPending', { amount: formatPrice(b.prepay_amount) })}` : ''} · {t(`dash.source.${b.source}` as TKey)}</p>
          {b.comment && <p className="muted">«{b.comment}»</p>}
          {(b.reference_text || b.reference_photos.length > 0) && (
            <div style={{ display: 'grid', gap: 8 }}>
              <b>{t('booking.reference')}</b>
              {b.reference_text && <p className="muted">«{b.reference_text}»</p>}
              {b.reference_photos.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {b.reference_photos.map((src, i) => <img key={i} src={src} alt={`${t('booking.reference')} ${i + 1}`} style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 10 }} />)}
                </div>
              )}
            </div>
          )}
          {uiStatus(b) === 'awaiting' && <InlineError>{t('dash.status.awaiting')}</InlineError>}
        </div>
      )}
    </Modal>
  );
}
