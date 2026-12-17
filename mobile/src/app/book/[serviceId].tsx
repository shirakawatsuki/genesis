import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api, ApiError, type Booking, type Master, type Promotion, type Slot } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { useAsync } from '@/lib/useAsync';
import { dayLabel, loc, parts, price, todayAlmaty, weekday, when } from '@/lib/format';
import { c } from '@/lib/theme';
import { B, Button, Card, Chip, ErrorView, Field, H1, H2, InlineError, Loading, P, Row, Screen } from '@/components/ui';
import { promoValue } from '@/components/PromoCard';

function discountOf(p: Promotion | null, full: number): number {
  if (!p) return 0;
  return p.discount_pct ? Math.min(full, Math.floor((full * p.discount_pct) / 100)) : Math.min(full, p.discount_fixed ?? 0);
}

/** Запись: мастер → дата → время → акция → контакты. Окна и акции — с сервера, цена и предоплата — как на сайте */
export default function BookScreen() {
  const { serviceId, master: fixedMaster } = useLocalSearchParams<{ serviceId: string; master?: string }>();
  const { t, lang } = useT();
  const { user } = useAuth();

  const base = useAsync(async () => {
    const svc = await api.service(serviceId);
    let masters: Master[] = [];
    if (svc.salon_id) masters = (await api.salon(svc.salon_id)).masters.filter((m) => svc.master_ids?.includes(m.id));
    else if (svc.master_ids?.[0]) masters = [(await api.master(fixedMaster || svc.master_ids[0])).master];
    return { svc, masters };
  }, [serviceId, fixedMaster]);
  const svc = base.data?.svc;
  const masters = base.data?.masters ?? [];

  const [masterId, setMasterId] = useState<string>(fixedMaster || 'any');
  useEffect(() => {
    if (masters.length === 1) setMasterId(masters[0].id);
  }, [masters]);

  const days = useAsync(() => (svc ? api.days(svc.id, masterId, todayAlmaty()) : Promise.resolve([])), [svc?.id, masterId]);
  const [date, setDate] = useState<string | null>(null);
  useEffect(() => {
    // первая дата со свободными окнами
    if (days.data && (!date || !days.data.some((d) => d.date === date))) setDate(days.data.find((d) => d.count > 0)?.date ?? days.data[0]?.date ?? null);
  }, [days.data, date]);

  const slots = useAsync(() => (svc && date ? api.slots(svc.id, masterId, date) : Promise.resolve(null)), [svc?.id, masterId, date]);
  const [slot, setSlot] = useState<Slot | null>(null);
  useEffect(() => setSlot(null), [date, masterId]);

  const promos = useAsync(() => (svc && date ? api.promotions({ service_id: svc.id, visit_date: date, ...(masterId !== 'any' ? { master_id: masterId } : {}) }) : Promise.resolve(null)), [svc?.id, date, masterId]);
  const [promoId, setPromoId] = useState<string | null>(null);
  const full = svc?.price ?? 0;
  useEffect(() => {
    // лучшая акция выбирается сама — клиент может отказаться
    const list = promos.data?.items ?? [];
    const best = [...list].sort((a, b) => discountOf(b, full) - discountOf(a, full))[0];
    setPromoId(best?.id ?? null);
  }, [promos.data, full]);
  const promo = promos.data?.items.find((p) => p.id === promoId) ?? null;
  const discount = discountOf(promo, full);
  const deposit = Math.min(svc?.prepay_amount ?? 0, full - discount);
  const prepayNow = !!svc?.needs_reference && deposit > 0;

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [comment, setComment] = useState('');
  const [age, setAge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<Booking | null>(null);

  const masterName = useMemo(() => Object.fromEntries(masters.map((m) => [m.id, m.name])), [masters]);

  const submit = async () => {
    if (!svc || !slot) return;
    if (name.trim().length < 2 || phone.replace(/\D/g, '').length < 10) return setErr(t('book.fill'));
    setBusy(true);
    setErr(null);
    try {
      const b = await api.book({
        service_id: svc.id,
        master_id: slot.master_id,
        starts_at: slot.starts_at,
        client_name: name.trim(),
        phone,
        comment,
        promotion_id: promo?.id ?? null,
        age_confirmed: age,
        prepay: prepayNow,
      });
      setDone(b);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail || t('common.offline') : t('common.error'));
      if (e instanceof ApiError && e.status === 409) slots.reload();
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <Screen>
        <H1>{t('book.done')}</H1>
        <Card style={{ gap: 8 }}>
          <P>{t('book.doneText', { service: loc(done.service.name, lang), when: when(done.starts_at, lang) })}</P>
          <P muted>{[done.master.name, done.salon?.name, done.salon?.address].filter(Boolean).join(' · ')}</P>
          <B>{price(done.price)}</B>
          {done.awaiting_confirmation && <P style={{ color: c.warning }}>{t('book.awaiting')}</P>}
        </Card>
        {user && <Button title={t('book.toBookings')} onPress={() => router.navigate('/bookings')} />}
        <Button title={t('tab.home')} variant="secondary" onPress={() => router.navigate('/')} />
      </Screen>
    );

  return (
    <Screen>
      {base.loading && !svc && <Loading />}
      {base.error && !svc ? <ErrorView error={base.error} onRetry={base.reload} /> : null}
      {svc && (
        <>
          <H1>{loc(svc.name, lang)}</H1>
          <P muted>{t('salon.min', { n: svc.duration_min })} · {price(full)}</P>

          {masters.length > 1 && !fixedMaster && (
            <View style={{ gap: 8 }}>
              <H2>{t('book.master')}</H2>
              <Row>
                <Chip label={t('book.anyMaster')} active={masterId === 'any'} onPress={() => setMasterId('any')} />
                {masters.map((m) => (
                  <Chip key={m.id} label={m.name} active={masterId === m.id} onPress={() => setMasterId(m.id)} />
                ))}
              </Row>
            </View>
          )}

          <H2>{t('book.date')}</H2>
          {days.error ? <ErrorView error={days.error} onRetry={days.reload} /> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {(days.data ?? []).map((d) => (
              <Chip
                key={d.date}
                label={`${weekday(d.date, lang)} ${parts(d.date).d}`}
                sub={!d.is_working ? t('book.dayOff') : d.count ? String(d.count) : '—'}
                active={d.date === date}
                onPress={() => setDate(d.date)}
              />
            ))}
          </ScrollView>

          {date && <H2>{t('book.time')} · {dayLabel(date, lang)}</H2>}
          {slots.loading && <Loading />}
          {slots.error ? <ErrorView error={slots.error} onRetry={slots.reload} /> : null}
          {slots.data && !slots.loading && (slots.data.slots.length === 0 ? <P muted>{t('book.noSlots')}</P> : null)}
          {slots.data && !slots.loading && (
            <Row>
              {slots.data.slots.map((x) => (
                <Chip
                  key={x.master_id + x.starts_at}
                  label={parts(x.starts_at).time}
                  sub={masterId === 'any' && masters.length > 1 ? masterName[x.master_id]?.split(' ')[0] : undefined}
                  active={slot?.starts_at === x.starts_at && slot.master_id === x.master_id}
                  onPress={() => setSlot(x)}
                />
              ))}
            </Row>
          )}

          {(promos.data?.items.length ?? 0) > 0 && (
            <View style={{ gap: 8 }}>
              <H2>{t('book.promo')}</H2>
              <Row>
                {promos.data!.items.map((p) => (
                  <Chip key={p.id} label={`${p.title} −${promoValue(p)}`} active={promoId === p.id} onPress={() => setPromoId(p.id)} />
                ))}
                <Chip label={t('book.noPromo')} active={!promoId} onPress={() => setPromoId(null)} />
              </Row>
            </View>
          )}

          {slot && (
            <Card style={{ gap: 12 }}>
              <B>{when(slot.starts_at, lang)} · {masterName[slot.master_id] ?? ''}</B>
              <Field label={t('book.name')} value={name} onChangeText={setName} autoComplete="name" />
              <Field label={t('book.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="+7 7XX XXX XX XX" />
              <Field label={t('book.comment')} value={comment} onChangeText={setComment} multiline />
              {svc.min_age ? (
                <Row>
                  <Switch value={age} onValueChange={setAge} trackColor={{ true: c.glowB }} />
                  <P>{t('book.age', { n: svc.min_age })}</P>
                </Row>
              ) : null}
              <Row style={{ justifyContent: 'space-between' }}>
                <P muted>{t('book.total')}</P>
                <Row>
                  {discount > 0 && <P muted style={{ textDecorationLine: 'line-through' }}>{price(full)}</P>}
                  <B style={{ fontSize: 18 }}>{price(full - discount)}</B>
                </Row>
              </Row>
              {deposit > 0 && <P muted style={{ fontSize: 13 }}>{prepayNow ? t('book.prepayNow', { amount: price(deposit) }) : t('book.deposit', { amount: price(deposit) })}</P>}
              <InlineError text={err} />
              <Button title={t('book.confirm')} onPress={submit} loading={busy} disabled={!!svc.min_age && !age} />
              <P muted style={{ fontSize: 12 }}>{t('book.consent')}</P>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
