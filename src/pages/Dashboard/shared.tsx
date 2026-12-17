import { useState } from 'react';
import { localize as l } from '@/lib/locale';
import { api, toApiError } from '@/api';
import { useT, type TKey } from '@/i18n';
import { Badge, Button, Input, Modal, InlineError, Textarea, useToast, type BadgeTone } from '@/components/ui';
import { SlotPicker } from '@/components/booking/SlotPicker';
import { isoToMs } from '@/lib/dates';
import { formatPrice, formatSlot, formatSlotInline, formatTime, formatDuration } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import type { BookingExpanded, BookingStatus, Slot } from '@/types';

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
  if (st === 'confirmed' && b.awaiting_confirmation) return <Badge tone="warning" dot>{t('dash.status.pending')}</Badge>;
  return <Badge tone={TONE[st]} dot>{t(`dash.status.${st}` as TKey)}</Badge>;
}

/** Действия с записью: подтвердить, перенести, отменить с причиной, отметить визит. onChange получает обновлённую запись. */
export function BookingActions({ b, onChange, compact }: { b: BookingExpanded; onChange: (b: BookingExpanded) => void; compact?: boolean }) {
  const { t } = useT();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [slot, setSlot] = useState<Slot | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const st = uiStatus(b);
  const started = isoToMs(b.starts_at) <= Date.now();

  const run = async (key: string, fn: () => Promise<BookingExpanded>, msg: (nb: BookingExpanded) => string) => {
    setBusy(key);
    setErr(null);
    try {
      const nb = await fn();
      onChange(nb);
      toast.show(msg(nb), 'success');
      return true;
    } catch (e) {
      const detail = toApiError(e).detail;
      setErr(detail);
      toast.show(detail, 'error');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const set = (status: BookingStatus) => run(status, () => api.bookings.setStatus(b.id, status), (nb) => t('dash.marked', { status: t(`dash.status.${uiStatus(nb)}` as TKey) }));
  const confirm = () => run('confirm', () => api.bookings.confirm(b.id), () => t('dash.confirmed'));
  const cancel = async () => {
    const ok = await run('cancel', async () => (await api.bookings.cancel(b.id, reason, true)).booking, () => t('dash.cancelledByMaster'));
    if (ok) setCancelOpen(false);
  };
  const move = async () => {
    if (!slot) return;
    const ok = await run('move', () => api.bookings.reschedule(b.id, slot.starts_at, reason, true), (nb) => t('dash.moved', { time: formatSlot(nb.starts_at, t) }));
    if (ok) setMoveOpen(false);
  };

  const size = compact ? 'sm' : 'sm';
  if (st === 'cancelled') return null;
  if (st === 'completed' || st === 'no_show') {
    return <Button size={size} variant="ghost" onClick={() => set('confirmed')} loading={busy === 'confirmed'}>{t('dash.undo')}</Button>;
  }
  return (
    <>
      {b.awaiting_confirmation && !started && <Button size={size} onClick={confirm} loading={busy === 'confirm'}>{t('dash.confirm')}</Button>}
      {started && <Button size={size} variant="dark" onClick={() => set('completed')} loading={busy === 'completed'}>{t('dash.markDone')}</Button>}
      {started && <Button size={size} variant="danger" onClick={() => set('no_show')} loading={busy === 'no_show'}>{t('dash.markNoShow')}</Button>}
      {!started && <Button size={size} variant="secondary" onClick={() => { setMoveOpen(true); setSlot(null); setReason(''); setErr(null); }}>{t('dash.move')}</Button>}
      {!started && <Button size={size} variant="ghost" onClick={() => { setCancelOpen(true); setReason(''); setErr(null); }}>{t('dash.markCancel')}</Button>}

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={t('dash.cancelTitle')}
        footer={<><Button variant="ghost" onClick={() => setCancelOpen(false)}>{t('me.cancelKeep')}</Button><Button variant="danger" onClick={cancel} loading={busy === 'cancel'}>{t('me.cancelConfirm')}</Button></>}
      >
        <div style={{ display: 'grid', gap: 12 }}>
          <p><b>{b.client_name}</b> · {l(b.service.name)} · {formatSlot(b.starts_at, t)}</p>
          <p className="muted">{b.payment_status === 'paid' ? t('dash.cancelRefund', { amount: formatPrice(b.prepaid_amount) }) : t('dash.cancelNotify')}</p>
          <Textarea label={t('dash.reasonLabel')} value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} rows={3} placeholder={t('dash.reasonPh')} />
          {err && <InlineError>{err}</InlineError>}
        </div>
      </Modal>

      <Modal
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        title={t('dash.moveTitle')}
        wide
        footer={<><Button variant="ghost" onClick={() => setMoveOpen(false)}>{t('common.cancel')}</Button><Button variant="dark" disabled={!slot} onClick={move} loading={busy === 'move'}>{slot ? t('me.rescheduleSave', { time: formatSlotInline(slot.starts_at, t) }) : t('dash.move')}</Button></>}
      >
        <div style={{ display: 'grid', gap: 12 }}>
          <p><b>{b.client_name}</b> · {l(b.service.name)} · {b.master.name} · {formatSlot(b.starts_at, t)}</p>
          <SlotPicker serviceId={b.service.id} masterId={b.master.id} value={slot} onChange={setSlot} excludeBookingId={b.id} idPrefix={`dm-${b.id.slice(0, 6)}`} />
          <Input label={t('dash.reasonMove')} value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} placeholder={t('dash.reasonPh')} />
          <p className="muted">{t('dash.moveNotify')}</p>
          {err && <InlineError>{err}</InlineError>}
        </div>
      </Modal>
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
          {b.status === 'cancelled' && b.cancelled_by && (
            <p className="muted">{t(b.cancelled_by === 'master' ? 'dash.cancelledByMasterNote' : 'dash.cancelledByClientNote')}{b.cancel_reason ? `: «${b.cancel_reason}»` : ''}</p>
          )}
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
