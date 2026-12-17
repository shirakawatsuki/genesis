import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api, ApiError, type Booking } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { useAsync } from '@/lib/useAsync';
import { addDays, parts, price, todayAlmaty, weekday } from '@/lib/format';
import { c } from '@/lib/theme';
import { Button, Card, Chip, Empty, ErrorView, H1, InlineError, Loading, P, Row, Screen } from '@/components/ui';
import { BookingCard, CancelBox } from '@/components/BookingCard';

export default function BookingsTab() {
  const { user } = useAuth();
  const { t } = useT();
  if (!user)
    return (
      <Screen>
        <H1>{t('tab.bookings')}</H1>
        <Empty text={t('auth.needLogin')} action={<Button title={t('auth.toProfile')} small onPress={() => router.navigate('/profile')} />} />
      </Screen>
    );
  return user.role === 'client' ? <ClientBookings /> : <Schedule />;
}

const nowIso = () => `${todayAlmaty()}T${new Date(Date.now() + 5 * 3600_000).toISOString().slice(11, 16)}`;

/** Клиент: предстоящие и история; отмена с причиной, демо-предоплата */
function ClientBookings() {
  const { t } = useT();
  const q = useAsync(() => api.myBookings(), []);
  useFocusEffect(useCallback(() => void q.refresh(), [q.refresh]));
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [note, setNote] = useState<string | null>(null);

  const { upcoming, past } = useMemo(() => {
    const now = nowIso();
    const all = q.data?.items ?? [];
    const up = all.filter((b) => b.status === 'confirmed' && b.starts_at.slice(0, 16) >= now).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const ids = new Set(up.map((b) => b.id));
    return { upcoming: up, past: all.filter((b) => !ids.has(b.id)).sort((a, b) => b.starts_at.localeCompare(a.starts_at)) };
  }, [q.data]);

  const replace = (b: Booking) => q.setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === b.id ? { ...x, ...b } : x)) } : d));
  const list = tab === 'upcoming' ? upcoming : past;

  return (
    <Screen refresh={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={c.accent} />}>
      <H1>{t('tab.bookings')}</H1>
      <Row>
        <Chip label={`${t('bookings.upcoming')} · ${upcoming.length}`} active={tab === 'upcoming'} onPress={() => setTab('upcoming')} />
        <Chip label={t('bookings.past')} active={tab === 'past'} onPress={() => setTab('past')} />
      </Row>
      {note && (
        <Card>
          <P style={{ color: c.success }}>{note}</P>
        </Card>
      )}
      {q.loading && !q.data && <Loading />}
      {q.error && !q.data ? <ErrorView error={q.error} onRetry={q.reload} /> : null}
      {q.data && list.length === 0 && <Empty text={tab === 'upcoming' ? t('bookings.empty') : t('bookings.emptyPast')} action={tab === 'upcoming' ? <Button title={t('tab.home')} small onPress={() => router.navigate('/')} /> : undefined} />}
      {list.map((b) => (
        <BookingCard key={b.id} b={b}>
          {tab === 'upcoming' && (
            <>
              {b.payment_status === 'pending' && <PayButton b={b} onPaid={(x) => { replace(x); setNote(t('bookings.paid')); }} />}
              <CancelBox
                b={b}
                label={t('bookings.cancel')}
                reasonLabel={t('bookings.cancelReason')}
                onDone={(x, refunded) => {
                  replace(x);
                  setNote(refunded ? t('bookings.refunded') : t('bookings.cancelled'));
                }}
              />
            </>
          )}
        </BookingCard>
      ))}
    </Screen>
  );
}

/** Демо-предоплата: карта и коды не запрашиваются, сервер только отмечает оплату */
function PayButton({ b, onPaid }: { b: Booking; onPaid: (b: Booking) => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <Button title={t('bookings.pay', { amount: price(b.prepay_amount) })} small onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: 8, width: '100%' }}>
      <P muted style={{ fontSize: 13 }}>{t('bookings.payText')}</P>
      <InlineError text={err} />
      <Row>
        <Button
          title={t('bookings.payTitle')}
          small
          loading={busy}
          onPress={async () => {
            setBusy(true);
            try {
              onPaid(await api.pay(b.id));
            } catch (e) {
              setErr(e instanceof ApiError ? e.detail || t('common.offline') : t('common.error'));
            } finally {
              setBusy(false);
            }
          }}
        />
        <Button title={t('common.cancel')} small variant="secondary" onPress={() => setOpen(false)} />
      </Row>
    </View>
  );
}

/** Мастер и владелец: записи на выбранный день, подтверждение, отметка визита, отмена с причиной */
function Schedule() {
  const { t, lang } = useT();
  const today = todayAlmaty();
  const [date, setDate] = useState(today);
  const [masterId, setMasterId] = useState<string | undefined>();
  const ws = useAsync(() => api.workspace(), []);
  const q = useAsync(() => api.dayBookings(date, masterId), [date, masterId]);
  useFocusEffect(useCallback(() => void q.refresh(), [q.refresh]));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const replace = (b: Booking) => q.setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === b.id ? { ...x, ...b } : x)) } : d));
  const act = async (id: string, fn: () => Promise<Booking>) => {
    setBusy(id);
    setErr(null);
    try {
      replace(await fn());
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail || t('common.offline') : t('common.error'));
    } finally {
      setBusy(null);
    }
  };

  const items = (q.data?.items ?? []).slice().sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const active = items.filter((b) => b.status !== 'cancelled');
  const strip = Array.from({ length: 14 }, (_, i) => addDays(today, i - 3));
  const now = nowIso();

  return (
    <Screen refresh={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={c.accent} />}>
      <H1>{t('tab.schedule')}</H1>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {strip.map((d) => (
          <Chip key={d} label={`${weekday(d, lang)} ${parts(d).d}`} sub={d === today ? t('common.today') : undefined} active={d === date} onPress={() => setDate(d)} />
        ))}
      </ScrollView>
      {(ws.data?.masters.length ?? 0) > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label={t('schedule.all')} active={!masterId} onPress={() => setMasterId(undefined)} />
          {ws.data!.masters.map((m) => (
            <Chip key={m.id} label={m.name} active={masterId === m.id} onPress={() => setMasterId(m.id)} />
          ))}
        </ScrollView>
      )}
      {q.data && <P muted>{t('schedule.total', { n: active.length, sum: price(active.reduce((s, b) => s + b.price, 0)) })}</P>}
      <InlineError text={err} />
      {q.loading && !q.data && <Loading />}
      {q.error && !q.data ? <ErrorView error={q.error} onRetry={q.reload} /> : null}
      {q.data && items.length === 0 && <Empty text={t('schedule.empty')} />}
      {items.map((b) => {
        const started = b.starts_at.slice(0, 16) <= now;
        return (
          <BookingCard key={b.id} b={b} business>
            {b.status === 'confirmed' && b.awaiting_confirmation && <Button title={t('schedule.confirm')} small loading={busy === b.id} onPress={() => act(b.id, () => api.confirm(b.id))} />}
            {b.status === 'confirmed' && started && (
              <>
                <Button title={t('schedule.completed')} small loading={busy === b.id} onPress={() => act(b.id, () => api.mark(b.id, 'completed'))} />
                <Button title={t('schedule.noShow')} small variant="secondary" onPress={() => act(b.id, () => api.mark(b.id, 'no_show'))} />
              </>
            )}
            {b.status === 'confirmed' && !started && <CancelBox b={b} label={t('schedule.cancel')} reasonLabel={t('schedule.cancelReason')} onDone={(x) => replace(x)} />}
          </BookingCard>
        );
      })}
      <View style={{ height: 8 }} />
    </Screen>
  );
}
