import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { api } from './api';
import { store } from './store';

const KEY = 'pushToken';

export type PushState = { status: 'on' } | { status: 'denied' } | { status: 'unavailable'; reason: 'noDevice' | 'noProject' | 'error' };

// пока приложение открыто — показываем баннер, как в фоне
if (Platform.OS !== 'web')
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });

/**
 * Разрешение на уведомления → Expo push token → POST /notifications/devices.
 * Сервер шлёт push на этот токен на языке приложения (напоминания, записи, отмены, акции).
 */
export async function registerPush(lang: string): Promise<PushState> {
  if (Platform.OS === 'web') return { status: 'unavailable', reason: 'noDevice' };
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Genesis',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#7C5CFF',
    });
  }
  if (!Device.isDevice) return { status: 'unavailable', reason: 'noDevice' };
  let perm = await Notifications.getPermissionsAsync();
  if (perm.status !== 'granted' && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
  if (perm.status !== 'granted') return { status: 'denied' };
  const projectId = (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) || Constants.easConfig?.projectId;
  if (!projectId) return { status: 'unavailable', reason: 'noProject' };
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.registerDevice(data, Platform.OS === 'ios' ? 'ios' : 'android', lang);
    await store.set(KEY, data);
    return { status: 'on' };
  } catch {
    return { status: 'unavailable', reason: 'error' };
  }
}

/** При выходе — отвязать телефон от аккаунта, чтобы push не приходили следующему пользователю */
export async function unregisterPush(): Promise<void> {
  const token = await store.get(KEY);
  if (!token) return;
  await api.removeDevice(token).catch(() => undefined);
  await store.set(KEY, null);
}
