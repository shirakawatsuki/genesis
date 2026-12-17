import { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts, Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Manrope_500Medium, Manrope_700Bold } from '@expo-google-fonts/manrope';
import * as Notifications from 'expo-notifications';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/lib/auth';
import { I18nProvider, useT } from '@/lib/i18n';
import { c, f } from '@/lib/theme';

/** Нажатие на push: напоминание или запись → «Записи», акция → главная, остальное → уведомления */
function openFromPush(data: Record<string, unknown> | undefined) {
  const kind = String(data?.kind ?? '');
  if (kind === 'promotion') router.navigate('/');
  else if (kind === 'reminder' || kind.startsWith('booking_')) router.navigate('/bookings');
  else router.navigate('/notifications');
}

function Nav() {
  const { t } = useT();
  useEffect(() => {
    if (Platform.OS === 'web') return; // в веб-сборке (для проверки) push нет
    // приложение открыли нажатием на push — и пока оно открыто
    Notifications.getLastNotificationResponseAsync().then((r) => r && openFromPush(r.notification.request.content.data as Record<string, unknown>));
    const sub = Notifications.addNotificationResponseReceivedListener((r) => openFromPush(r.notification.request.content.data as Record<string, unknown>));
    return () => sub.remove();
  }, []);
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.ink,
        headerTitleStyle: { fontFamily: f.sansBold },
        headerBackTitle: t('common.back'),
        contentStyle: { backgroundColor: c.bg },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="salon/[id]" options={{ title: '' }} />
      <Stack.Screen name="master/[id]" options={{ title: '' }} />
      <Stack.Screen name="book/[serviceId]" options={{ title: t('book.title') }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({ Fraunces_600SemiBold, Manrope_500Medium, Manrope_700Bold });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <AuthProvider>
          <StatusBar style="light" />
          <Nav />
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
