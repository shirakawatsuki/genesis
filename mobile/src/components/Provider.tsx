import { RefreshControl, View } from 'react-native';
import { router, Stack } from 'expo-router';
import type { Master, Salon, Service } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { loc, price } from '@/lib/format';
import { c } from '@/lib/theme';
import { B, Card, ErrorView, H1, H2, Loading, P, Row, Screen } from './ui';

type Data = { salon: Salon | null; masters: Master[]; services: Service[]; title: string; subtitle: string };

/** Страница салона или частного мастера: мастера и услуги, по нажатию на услугу — запись */
export function ProviderPage({ q, onlyMaster }: { q: { data: Data | null; error: unknown; loading: boolean; refreshing: boolean; reload: () => void; refresh: () => void }; onlyMaster?: string }) {
  const { t, lang } = useT();
  const d = q.data;
  return (
    <Screen refresh={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={c.accent} />}>
      <Stack.Screen options={{ title: d?.title ?? '' }} />
      {q.loading && !d && <Loading />}
      {q.error && !d ? <ErrorView error={q.error} onRetry={q.reload} /> : null}
      {d && (
        <>
          <H1>{d.title}</H1>
          <P muted>{d.subtitle}</P>
          {d.masters.length > 1 && (
            <View style={{ gap: 8 }}>
              <H2>{t('salon.masters')}</H2>
              {d.masters.map((m) => (
                <Card key={m.id}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <B>{m.name}</B>
                    <B style={{ color: c.warning }}>★ {m.rating.toFixed(1)}</B>
                  </Row>
                  <P muted style={{ fontSize: 13 }}>{loc(m.role, lang)}</P>
                </Card>
              ))}
            </View>
          )}
          <H2>{t('salon.services')}</H2>
          {d.services.map((svc) => (
            <Card key={svc.id} onPress={() => router.push({ pathname: '/book/[serviceId]', params: { serviceId: svc.id, ...(onlyMaster ? { master: onlyMaster } : {}) } })}>
              <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                <B style={{ flex: 1 }}>{loc(svc.name, lang)}</B>
                <B>{price(svc.price)}</B>
              </Row>
              <P muted numberOfLines={2} style={{ fontSize: 13 }}>{loc(svc.description, lang)}</P>
              <Row style={{ justifyContent: 'space-between' }}>
                <P muted style={{ fontSize: 13 }}>{t('salon.min', { n: svc.duration_min })}</P>
                <B style={{ color: '#C9BCFF', fontSize: 14 }}>{t('salon.book')} →</B>
              </Row>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
