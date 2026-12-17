import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { api, type City, type SearchItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { useAsync } from '@/lib/useAsync';
import { price, when } from '@/lib/format';
import { c } from '@/lib/theme';
import { B, Badge, Card, Chip, Empty, ErrorView, H1, H2, Loading, P, Row, Screen } from '@/components/ui';
import { PromoCard } from '@/components/PromoCard';

function open(it: SearchItem) {
  router.push(it.kind === 'salon' ? `/salon/${it.id}` : `/master/${it.id}`);
}

/** Главная: город, действующие акции и каталог салонов и частных мастеров (с сервера, по рейтингу) */
export default function Home() {
  const { t, lang } = useT();
  const { user } = useAuth();
  const [city, setCity] = useState<City>(user?.city ?? 'almaty');
  useEffect(() => {
    if (user?.city) setCity(user.city);
  }, [user?.city]);
  const list = useAsync(() => Promise.all([api.search(city), api.promotions({ city })]), [city]);
  const [items, promos] = list.data ?? [[] as never, null];

  return (
    <Screen refresh={<RefreshControl refreshing={list.refreshing} onRefresh={list.refresh} tintColor={c.accent} />}>
      <H1>Genesis</H1>
      <Row>
        {(['almaty', 'astana'] as City[]).map((x) => (
          <Chip key={x} label={t(`city.${x}`)} active={city === x} onPress={() => setCity(x)} />
        ))}
      </Row>
      {list.loading && !list.data ? <Loading /> : null}
      {list.error && !list.data ? <ErrorView error={list.error} onRetry={list.reload} /> : null}
      {promos && promos.items.length > 0 && (
        <View style={{ gap: 10 }}>
          <H2>{t('home.promos')}</H2>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {promos.items.map((p) => (
              <PromoCard
                key={p.id}
                p={p}
                width={260}
                onPress={p.owner.kind === 'salon' && p.owner.id ? () => router.push(`/salon/${p.owner.id}`) : p.owner.kind === 'master' && p.owner.id ? () => router.push(`/master/${p.owner.id}`) : undefined}
              />
            ))}
          </ScrollView>
        </View>
      )}
      {list.data && (
        <View style={{ gap: 10 }}>
          <H2>{t('home.title')}</H2>
          {items.items.length === 0 && <Empty text={t('home.empty')} />}
          {items.items.map((it) => (
            <Card key={it.kind + it.id} onPress={() => open(it)} style={{ flexDirection: 'row', gap: 12 }}>
              <LinearGradient colors={(it.salon?.photos[0]?.gradient as [string, string] | undefined) ?? [c.glowA, c.glowB]} style={{ width: 56, height: 56, borderRadius: 14 }} />
              <View style={{ flex: 1, gap: 4 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <B style={{ flex: 1 }}>{it.name}</B>
                  <B style={{ color: c.warning }}>★ {it.rating.toFixed(1)}</B>
                </Row>
                <P muted numberOfLines={1} style={{ fontSize: 13 }}>{it.address}</P>
                <Row>
                  <Badge text={it.kind === 'salon' ? t('home.salon') : t('home.private')} tone="muted" />
                  {it.home_visit && <Badge text={t('home.homeVisit')} tone="info" />}
                  {it.min_price > 0 && <P style={{ fontSize: 13 }}>{t('home.from', { price: price(it.min_price) })}</P>}
                </Row>
                {it.nearest_slot && <P style={{ fontSize: 13, color: c.success }}>{t('home.nearest', { when: when(it.nearest_slot.starts_at, lang) })}</P>}
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
