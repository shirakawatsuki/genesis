import { useEffect, useState } from 'react';
import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { api } from '@/lib/api';
import { c, f } from '@/lib/theme';

const ICON: Record<string, string> = { index: '✦', bookings: '◷', notifications: '◉', profile: '☺' };

export default function TabsLayout() {
  const { t } = useT();
  const { user } = useAuth();
  const [unread, setUnread] = useState(0);
  const insets = useSafeAreaInsets();

  // счётчик на вкладке уведомлений — раз в минуту, пока приложение открыто
  useEffect(() => {
    if (!user) return setUnread(0);
    const load = () => api.notifications().then((r) => setUnread(r.unread)).catch(() => undefined);
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [user]);

  const business = user && user.role !== 'client';
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: { backgroundColor: '#0B1122', borderTopColor: 'rgba(255,255,255,0.08)', height: 62 + insets.bottom, paddingTop: 6, paddingBottom: 6 + insets.bottom },
        tabBarActiveTintColor: '#B9A8FF',
        tabBarInactiveTintColor: c.muted,
        tabBarLabelStyle: { fontFamily: f.sansBold, fontSize: 11, marginTop: -2, overflow: 'visible' },
        tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>{ICON[route.name] ?? '•'}</Text>,
      })}
    >
      <Tabs.Screen name="index" options={{ title: t('tab.home') }} />
      <Tabs.Screen name="bookings" options={{ title: business ? t('tab.schedule') : t('tab.bookings') }} />
      <Tabs.Screen
        name="notifications"
        options={{ title: t('tab.notifications'), tabBarBadge: unread ? (unread > 99 ? '99+' : unread) : undefined }}
        listeners={{ focus: () => setUnread(0) }}
      />
      <Tabs.Screen name="profile" options={{ title: t('tab.profile') }} />
    </Tabs>
  );
}
