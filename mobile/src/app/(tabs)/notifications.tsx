import { useCallback } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api, type AppNotification } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useT, type Key } from '@/lib/i18n';
import { useAsync } from '@/lib/useAsync';
import { type, when } from '@/lib/notifText';
import { c } from '@/lib/theme';
import { B, Button, Card, Empty, ErrorView, H1, Loading, P, Screen } from '@/components/ui';

export default function NotificationsTab() {
  const { user } = useAuth();
  const { t, lang } = useT();
  const q = useAsync(() => (user ? api.notifications() : Promise.resolve(null)), [user?.id]);
  // открыли вкладку — обновили и отметили прочитанными
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      q.refresh();
      const id = setTimeout(() => api.readNotifications().catch(() => undefined), 1500);
      return () => clearTimeout(id);
    }, [user, q.refresh]),
  );

  if (!user)
    return (
      <Screen>
        <H1>{t('tab.notifications')}</H1>
        <Empty text={t('auth.needLogin')} action={<Button title={t('auth.toProfile')} small onPress={() => router.navigate('/profile')} />} />
      </Screen>
    );

  const open = (n: AppNotification) => {
    if (n.kind === 'promotion') router.navigate('/');
    else if (n.kind === 'reminder' || n.kind.startsWith('booking_') || n.kind === 'schedule') router.navigate('/bookings');
  };

  return (
    <Screen refresh={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={c.accent} />}>
      <H1>{t('tab.notifications')}</H1>
      {q.loading && !q.data && <Loading />}
      {q.error && !q.data ? <ErrorView error={q.error} onRetry={q.reload} /> : null}
      {q.data && q.data.items.length === 0 && <Empty text={t('notif.empty')} />}
      {q.data?.items.map((n) => {
        const { title, body } = type(n, t as (k: Key) => string, lang);
        return (
          <Card key={n.id} onPress={() => open(n)} style={!n.read ? { borderColor: 'rgba(124,92,255,0.6)' } : undefined}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              {!n.read && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.glowB }} />}
              <B style={{ flex: 1 }}>{title}</B>
            </View>
            <P muted>{body}</P>
            <P muted style={{ fontSize: 12 }}>{when(n.created_at, lang)}</P>
          </Card>
        );
      })}
    </Screen>
  );
}


