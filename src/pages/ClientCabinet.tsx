import { useEffect, useMemo, useState } from 'react';
import { localize as l } from '@/lib/locale';
import { useCityPath } from '@/hooks/useCity';
import { Link, useSearchParams } from 'react-router-dom';
import { accountLinks } from '@/components/layout/AccountMenu';
import { api, FREE_CANCEL_HOURS, FREE_RESCHEDULES, toApiError } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/hooks/useAuth';
import { PhoneLogin } from '@/components/auth/PhoneLogin';
import { ProfilePanel } from '@/components/auth/ProfilePanel';
import { HistoryFilters, useHistoryFilters } from '@/components/booking/HistoryFilters';
import { displayPhone } from '@/lib/phone';
import { Page } from '@/components/layout/Page';
import { Badge, Button, EmptyState, ErrorState, Icon, InlineError, Modal, PhotoBox, Rating, Skeleton, Tabs, TabPanel, Textarea, useToast, type BadgeTone } from '@/components/ui';
import { MasterCard } from '@/components/cards/MasterCard';
import { FavoriteButton } from '@/components/cards/FavoriteButton';
import { SlotPicker } from '@/components/booking/SlotPicker';
import { PrepayPayment } from '@/components/booking/PrepayPayment';
import { dayOfMonth, isoToMs, parseIso, minToHHMM, todayKey } from '@/lib/dates';
import { formatDayLabel, formatMonth, formatPrice, formatSlot, formatSlotInline, formatDuration, weekdayShort } from '@/lib/format';
import type { BookingExpanded, PaymentMethod, PaymentStatus, Slot } from '@/types';
import s from './ClientCabinet.module.css';
import { cx } from '@/lib/cx';

type Tab = 'upcoming' | 'past' | 'cancelled' | 'favorites' | 'profile';
const STATUS_TONE: Record<string, BadgeTone> = { confirmed: 'success', cancelled: 'neutral', completed: 'accent', no_show: 'danger' };
const PAY_TONE: Record<PaymentStatus, BadgeTone> = { not_required: 'neutral', pending: 'warning', paid: 'accent', refunded: 'success', kept: 'danger' };

export default function ClientCabinet() {
  const { t } = useT();
  const toast = useToast();
  const cp = useCityPath();
  const [params, setParams] = useSearchParams();
  const [tab, setTabState] = useState<Tab>(() => (['upcoming', 'past', 'cancelled', 'favorites', 'profile'].includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'upcoming'));
  const user = useAuth();
  // вкладка — в адресе: ссылки «Профиль» из меню кабинета открывают нужную сразу
  const setTab = (v: Tab) => {
    setTabState(v);
    setParams((p) => { const n = new URLSearchParams(p); if (v === 'upcoming') n.delete('tab'); else n.set('tab', v); n.delete('login'); return n; }, { replace: true });
  };
  useEffect(() => {
    const v = params.get('tab') as Tab | null;
    if (v && v !== tab && ['upcoming', 'past', 'cancelled', 'favorites', 'profile'].includes(v)) setTabState(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  useEffect(() => {
    if (!user && tab === 'profile') setTabState('upcoming');
  }, [user, tab]);
  const [loginOpen, setLoginOpen] = useState(() => params.get('login') === '1');
  const res = useAsync(() => api.bookings.listMine(), [user?.id]);
  const favs = useAsync(() => api.favorites.list(), [tab, user?.id]);
  const [cancelling, setCancelling] = useState<BookingExpanded | null>(null);
  const [moving, setMoving] = useState<BookingExpanded | null>(null);
  const [paying, setPaying] = useState<BookingExpanded | null>(null);
  const [newSlot, setNewSlot] = useState<Slot | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalErr, setModalErr] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const canDelete = !api.auth.required || user?.role === 'client';

  const now = Date.now();
  const { upcoming, past, cancelled } = useMemo(() => {
    const items = res.data?.items ?? [];
    const up = items.filter((b) => b.status === 'confirmed' && isoToMs(b.ends_at) > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const pa = items.filter((b) => !up.includes(b) && b.status !== 'cancelled');
    const ca = items.filter((b) => b.status === 'cancelled');
    return { upcoming: up, past: pa, cancelled: ca };
  }, [res.data, now]);
  const [reason, setReason] = useState('');
  const hist = useHistoryFilters(past);

  const replace = (b: BookingExpanded) => res.setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === b.id ? b : x)) } : d));

  const doCancel = async () => {
    if (!cancelling) return;
    setBusy(true);
    setModalErr(null);
    try {
      const r = await api.bookings.cancel(cancelling.id, reason);
      replace(r.booking);
      toast.show(cancelling.payment_status === 'paid' ? (r.deposit_refunded ? t('me.cancelledRefund') : t('me.cancelledKept')) : t('me.cancelled'), 'success');
      setCancelling(null);
    } catch (e) {
      setModalErr(toApiError(e).detail);
    } finally {
      setBusy(false);
    }
  };

  const doMove = async () => {
    if (!moving || !newSlot) return;
    setBusy(true);
    setModalErr(null);
    try {
      const b = await api.bookings.reschedule(moving.id, newSlot.starts_at);
      replace(b);
      toast.show(t('me.rescheduled', { time: formatSlotInline(b.starts_at, t) }), 'success');
      setMoving(null);
    } catch (e) {
      setModalErr(toApiError(e).detail);
    } finally {
      setBusy(false);
    }
  };

  const doPay = async (method: PaymentMethod) => {
    if (!paying) return;
    setModalErr(null);
    try {
      const b = await api.bookings.pay(paying.id, method);
      replace(b);
      toast.show(t('me.paid', { amount: formatPrice(b.prepaid_amount) }), 'success');
      setPaying(null);
    } catch (e) {
      setModalErr(toApiError(e).detail);
    }
  };

  const doDelete = async () => {
    setBusy(true);
    setModalErr(null);
    try {
      await api.account.deleteMe();
      setDeleting(false);
      toast.show(t('me.deleted'), 'success');
      res.reload();
      favs.reload();
    } catch (e) {
      setModalErr(toApiError(e).detail);
    } finally {
      setBusy(false);
    }
  };

  const hoursLeft = cancelling ? (isoToMs(cancelling.starts_at) - now) / 3_600_000 : 0;
  const favCount = (favs.data?.salons.length ?? 0) + (favs.data?.masters.length ?? 0);

  return (
    <Page sand>
      <div className="wrap">
        <div className={s.top}>
          <h1>{api.auth.required ? t('account.cabinet') : t('me.title')}</h1>
          {!api.auth.required && <p>{t('me.subtitle', { name: api.bookings.demoClient().name })}</p>}
          {api.auth.required && user && (
            <p className={s.authRow}>
              {t('auth.loggedAsName', { name: user.name || displayPhone(user.phone), phone: displayPhone(user.phone) })}
              <Button variant="link" onClick={() => api.auth.logout()}>{t('auth.logout')}</Button>
            </p>
          )}
          {api.auth.required && user && (user.role !== 'client' || user.is_admin) && (
            <div className={s.quick}>
              {accountLinks(user).filter((x) => !x.to.startsWith('/me')).map((x) => (
                <Button key={x.key} to={x.to} variant="outline" size="sm" leading={<Icon name={x.icon} size={16} />}>{t(x.key)}</Button>
              ))}
            </div>
          )}
        </div>
        {api.auth.required && !user && (
          <div className={s.authBox}>
            {loginOpen ? (
              <PhoneLogin title={t('auth.meTitle')} text={t('auth.meText')} onDone={() => setLoginOpen(false)} />
            ) : (
              <p className={s.authRow}>
                {t('auth.meText')}
                <Button variant="outline" size="sm" onClick={() => setLoginOpen(true)}>{t('auth.meShow')}</Button>
              </p>
            )}
          </div>
        )}
        <div className={s.tabs}>
          <Tabs
            aria-label={t('me.title')}
            idPrefix="me"
            withPanels
            value={tab}
            onChange={setTab}
            items={[
              { value: 'upcoming', label: t('me.tab.upcoming'), badge: upcoming.length },
              { value: 'past', label: t('me.tab.history') },
              { value: 'cancelled', label: t('me.tab.cancelled') },
              { value: 'favorites', label: t('me.tab.favorites'), badge: favCount },
              ...(api.auth.required && user ? [{ value: 'profile' as Tab, label: t('me.tab.profile') }] : []),
            ]}
          />
        </div>

        <TabPanel idPrefix="me" value={tab}>
          {tab === 'profile' && user && <ProfilePanel user={user} />}
          {tab !== 'favorites' && tab !== 'profile' && res.error && <ErrorState message={res.error.detail} onRetry={res.reload} />}
          {tab !== 'favorites' && tab !== 'profile' && res.loading && (
            <div className={s.list}>{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={130} r={18} />)}</div>
          )}

          {tab === 'upcoming' && res.data && (
            upcoming.length === 0 ? (
              <EmptyState icon="calendar" title={t('me.emptyUpcoming')} text={t('me.emptyUpcomingText')} actions={<Button to={cp('/catalog?available_today=1')}>{t('me.findSlot')}</Button>} />
            ) : (
              <ul className={s.list}>
                {upcoming.map((b) => (
                  <BookingCard key={b.id} b={b}>
                    {b.payment_status === 'pending' && (
                      <Button size="sm" onClick={() => { setPaying(b); setModalErr(null); }} leading={<Icon name="wallet" size={16} />}>{t('me.payNow', { amount: formatPrice(b.prepay_amount) })}</Button>
                    )}
                    {b.reschedule_count < FREE_RESCHEDULES ? (
                      <Button size="sm" variant="dark" onClick={() => { setMoving(b); setNewSlot(null); setModalErr(null); }} leading={<Icon name="refresh" size={16} />}>{t('me.reschedule')}</Button>
                    ) : (
                      <Badge>{t('me.rescheduleUsed')}</Badge>
                    )}
                    <Button size="sm" variant="danger" onClick={() => { setCancelling(b); setReason(''); setModalErr(null); }}>{t('me.cancel')}</Button>
                    <Button size="sm" variant="secondary" to={b.salon ? `/${b.salon.city}/salon/${b.salon.id}` : `/${b.master.city}/master/${b.master.id}`} leading={<Icon name="pin" size={16} />}>{t('me.route')}</Button>
                  </BookingCard>
                ))}
              </ul>
            )
          )}

          {tab === 'cancelled' && res.data && (
            cancelled.length === 0 ? (
              <EmptyState icon="calendar" title={t('me.emptyCancelled')} text={t('me.emptyCancelledText')} />
            ) : (
              <ul className={s.list}>
                {cancelled.map((b) => (
                  <BookingCard key={b.id} b={b} past>
                    <Button size="sm" variant="dark" to={`/${b.master.city}/book?${b.salon ? `salon_id=${b.salon.id}&` : ''}master_id=${b.master.id}&service_id=${b.service.id}`}>{t('me.bookAgain')}</Button>
                  </BookingCard>
                ))}
              </ul>
            )
          )}

          {tab === 'past' && res.data && (
            past.length === 0 ? (
              <EmptyState icon="clock" title={t('me.emptyPast')} text={t('me.emptyPastText')} />
            ) : (
              <>
              <HistoryFilters h={hist} />
              {hist.filtered.length === 0 && <EmptyState icon="filter" title={t('hist.empty')} />}
              <ul className={s.list}>
                {hist.filtered.map((b) => (
                  <BookingCard key={b.id} b={b} past>
                    <Button size="sm" variant="dark" to={`/${b.master.city}/book?${b.salon ? `salon_id=${b.salon.id}&` : ''}master_id=${b.master.id}&service_id=${b.service.id}`}>{t('me.repeat')}</Button>
                  </BookingCard>
                ))}
              </ul>
              </>
            )
          )}

          {tab === 'favorites' && (
            favs.error ? <ErrorState message={favs.error.detail} onRetry={favs.reload} /> : favs.loading && !favs.data ? (
              <div className={s.favGrid}>{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={220} r={18} />)}</div>
            ) : favCount === 0 ? (
              <EmptyState icon="heart" title={t('me.emptyFav')} text={t('me.emptyFavText')} actions={<Button to={cp('/catalog')} variant="dark">{t('nav.catalog')}</Button>} />
            ) : (
              <>
                {favs.data!.salons.length > 0 && (
                  <>
                    <h2 className={s.favH}>{t('me.favSalons')}</h2>
                    <ul className={s.favGrid}>
                      {favs.data!.salons.map((sl) => (
                        <li key={sl.id}>
                          <article className={s.salonCard}>
                            <div style={{ position: 'relative' }}>
                              <PhotoBox name={sl.name} photo={sl.photos[0]} ratio="16 / 9" cover={{ theme: sl.categories[0], seed: sl.id }} />
                              <FavoriteButton kind="salon" id={sl.id} name={sl.name} />
                            </div>
                            <div className={s.info}>
                              <h3><Link to={`/${sl.city}/salon/${sl.id}`}>{sl.name}</Link></h3>
                              <Rating value={sl.rating} count={sl.reviews_count} />
                              <p>{t(`district.${sl.district}` as TKey)} · {sl.address}</p>
                            </div>
                          </article>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {favs.data!.masters.length > 0 && (
                  <>
                    <h2 className={s.favH}>{t('me.favMasters')}</h2>
                    <ul className={s.favGrid}>
                      {favs.data!.masters.map((m) => <li key={m.id}><MasterCard master={m} /></li>)}
                    </ul>
                  </>
                )}
              </>
            )
          )}
        </TabPanel>

        <p className={cx(s.authRow, s.privacyRow)}>
          <Icon name="shield" size={16} />
          <span>{t('me.privacyRow')} <Link to="/privacy" className={s.privacyLink}>{t('privacy.link')}</Link></span>
          {canDelete && (
            <Button variant="link" className={s.deleteLink} onClick={() => { setDeleting(true); setModalErr(null); }}>{t('me.deleteBtn')}</Button>
          )}
        </p>
      </div>

      <Modal
        open={deleting}
        onClose={() => setDeleting(false)}
        title={t('me.deleteTitle')}
        footer={<><Button variant="ghost" onClick={() => setDeleting(false)}>{t('common.cancel')}</Button><Button variant="danger" onClick={doDelete} loading={busy}>{t('me.deleteConfirm')}</Button></>}
      >
        <p>{api.auth.required ? t('me.deleteText') : t('me.deleteTextDemo')}</p>
        {modalErr && <div style={{ marginTop: 12 }}><InlineError>{modalErr}</InlineError></div>}
      </Modal>

      <Modal
        open={!!cancelling}
        onClose={() => setCancelling(null)}
        title={t('me.cancelTitle')}
        footer={<><Button variant="ghost" onClick={() => setCancelling(null)}>{t('me.cancelKeep')}</Button><Button variant="danger" onClick={doCancel} loading={busy}>{t('me.cancelConfirm')}</Button></>}
      >
        {cancelling && (
          <>
            <p className={s.modalSummary}><b>{l(cancelling.service.name)}</b> · {formatSlot(cancelling.starts_at, t)} · {cancelling.master.name}</p>
            <p>
              {cancelling.payment_status !== 'paid'
                ? t('me.cancelFree', { h: FREE_CANCEL_HOURS })
                : hoursLeft >= FREE_CANCEL_HOURS
                  ? t('me.cancelFreeDeposit', { h: FREE_CANCEL_HOURS, amount: formatPrice(cancelling.prepaid_amount) })
                  : t('me.cancelLate', { h: FREE_CANCEL_HOURS, amount: formatPrice(cancelling.prepaid_amount) })}
            </p>
            <div style={{ marginTop: 12 }}>
              <Textarea label={t('me.cancelReason')} value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} rows={2} placeholder={t('me.cancelReasonPh')} />
            </div>
            {modalErr && <div style={{ marginTop: 12 }}><InlineError>{modalErr}</InlineError></div>}
          </>
        )}
      </Modal>

      <Modal open={!!paying} onClose={() => setPaying(null)} title={t('me.payTitle')}>
        {paying && (
          <>
            <p className={s.modalSummary}><b>{l(paying.service.name)}</b> · {formatSlot(paying.starts_at, t)} · {paying.master.name}</p>
            <PrepayPayment amount={paying.prepay_amount} seed={paying.id} onPaid={doPay} />
            {modalErr && <div style={{ marginTop: 12 }}><InlineError>{modalErr}</InlineError></div>}
          </>
        )}
      </Modal>

      <Modal
        open={!!moving}
        onClose={() => setMoving(null)}
        title={t('me.rescheduleTitle')}
        wide
        footer={<><Button variant="ghost" onClick={() => setMoving(null)}>{t('common.cancel')}</Button><Button variant="dark" disabled={!newSlot} onClick={doMove} loading={busy}>{newSlot ? t('me.rescheduleSave', { time: formatSlotInline(newSlot.starts_at, t) }) : t('me.reschedule')}</Button></>}
      >
        {moving && (
          <>
            <p className={s.modalSummary}><b>{l(moving.service.name)}</b> · {moving.master.name} · {formatSlot(moving.starts_at, t)}</p>
            <SlotPicker serviceId={moving.service.id} masterId={moving.master.id} value={newSlot} onChange={setNewSlot} excludeBookingId={moving.id} idPrefix="mv" />
            {modalErr && <div style={{ marginTop: 12 }}><InlineError>{modalErr}</InlineError></div>}
          </>
        )}
      </Modal>
    </Page>
  );
}

function BookingCard({ b, past, children }: { b: BookingExpanded; past?: boolean; children: React.ReactNode }) {
  const { t } = useT();
  const { date, minutes } = parseIso(b.starts_at);
  const status = b.status === 'confirmed' && past ? 'past' : b.status;
  const isToday = date === todayKey();
  return (
    <li className={cx(s.bk, past && s.past)}>
      <div className={s.date} aria-hidden="true">
        <span>{isToday ? t('common.today') : weekdayShort(date, t)}</span>
        <b>{dayOfMonth(date)}</b>
        <span>{formatMonth(date)}</span>
        <strong>{minToHHMM(minutes)}</strong>
      </div>
      <div className={s.body}>
        <div className={s.row}>
          <h3>{l(b.service.name)}</h3>
          {b.awaiting_confirmation && b.status === 'confirmed' && !past ? (
            <Badge tone="warning" dot>{t('me.status.pending')}</Badge>
          ) : (
            <Badge tone={status === 'past' ? 'neutral' : STATUS_TONE[b.status]} dot>{t(`me.status.${status}` as TKey)}</Badge>
          )}
        </div>
        {b.status === 'cancelled' && b.cancelled_by && (
          <p className={s.cancelNote}>
            <Icon name="info" size={14} /> {t(b.cancelled_by === 'master' ? 'me.cancelledByMaster' : 'me.cancelledByYou')}{b.cancel_reason ? `: «${b.cancel_reason}»` : ''}
          </p>
        )}
        <p className="sr-only">{formatDayLabel(date, t)}, {minToHHMM(minutes)}</p>
        <div className={s.meta}>
          <span><Icon name="user" size={14} /> {b.master.name}</span>
          <span><Icon name="clock" size={14} /> {formatDuration(b.service.duration_min, t)}</span>
          {b.salon ? <Link to={`/${b.salon.city}/salon/${b.salon.id}`}><Icon name="pin" size={14} /> {b.salon.name}, {b.salon.address}</Link> : <span><Icon name="pin" size={14} /> {b.master.address}</span>}
        </div>
        <div className={s.row} style={{ alignItems: 'center' }}>
          <span className={s.price}>{formatPrice(b.price)}</span>
          {b.payment_status !== 'not_required' && (
            <Badge tone={PAY_TONE[b.payment_status]} dot>
              {t(`me.pay.${b.payment_status}` as TKey)} · {formatPrice(b.prepay_amount || b.prepaid_amount)}
            </Badge>
          )}
        </div>
        {(b.reference_text || b.reference_photos.length > 0) && (
          <div className={s.ref}>
            <span>{t('me.reference')}:</span>
            {b.reference_text && <q>{b.reference_text}</q>}
            {b.reference_photos.map((src, i) => <img key={i} src={src} alt={`${t('booking.reference')} ${i + 1}`} />)}
          </div>
        )}
        <div className={s.actions}>{children}</div>
      </div>
    </li>
  );
}
