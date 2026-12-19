import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { registerPushToken, unregisterPushToken } from '../api/push';

export const PUSH_ENABLED_KEY = 'push.enabled';
export const PUSH_CHANNEL_ID = 'orders';

export type PushPreference = 'unset' | 'on' | 'off';
export type EnableResult = 'enabled' | 'denied' | 'failed';

/** Mocks mode never talks to Expo (brief AC-8). */
export function isPushAvailable(): boolean {
  return process.env.EXPO_PUBLIC_USE_MOCKS !== '1';
}

export async function getPushPreference(): Promise<PushPreference> {
  const value = await SecureStore.getItemAsync(PUSH_ENABLED_KEY);
  if (value === 'true') return 'on';
  if (value === 'false') return 'off';
  return 'unset';
}

/** Foreground: the app already shows a Toast from the socket, so the OS shows nothing (AC-6). */
export function configureForegroundHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function currentToken(): Promise<string> {
  const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId;
  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  return token.data;
}

async function registerThisDevice(): Promise<void> {
  await Notifications.setNotificationChannelAsync(PUSH_CHANNEL_ID, {
    name: 'ออเดอร์',
    // No `sound`: omitted = the system default; 'default' is read as a custom file name and fails.
    importance: Notifications.AndroidImportance.HIGH,
  });
  await registerPushToken({ token: await currentToken(), platform: Platform.OS === 'android' ? 'android' : 'ios' });
}

/** "ไว้ทีหลัง": remembered as off so the first-run screen never shows again; อื่นๆ can still turn it on. */
export async function skipPush(): Promise<void> {
  await SecureStore.setItemAsync(PUSH_ENABLED_KEY, 'false');
}

/** Asks the OS permission if needed, then registers the token. */
export async function enablePush(): Promise<EnableResult> {
  try {
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (!permission.granted) {
      await SecureStore.setItemAsync(PUSH_ENABLED_KEY, 'false');
      return 'denied';
    }
    await registerThisDevice();
    await SecureStore.setItemAsync(PUSH_ENABLED_KEY, 'true');
    return 'enabled';
  } catch (error) {
    console.warn('push registration failed', error);
    return 'failed';
  }
}

/** Every start while signed in and on: refresh `last_seen_at`; never prompts. */
export async function syncPushRegistration(): Promise<void> {
  if ((await getPushPreference()) !== 'on') return;
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;
  try {
    await registerThisDevice();
  } catch (error) {
    console.warn('push token refresh failed', error);
  }
}

/** Mute = this device unregisters. */
export async function disablePush(): Promise<void> {
  await unregisterPushToken(await currentToken());
  await SecureStore.setItemAsync(PUSH_ENABLED_KEY, 'false');
}

/** Before logout: only when push is on here. Callers ignore its failure — logout must go on. */
export async function unregisterPushForLogout(): Promise<void> {
  if ((await getPushPreference()) !== 'on') return;
  await unregisterPushToken(await currentToken());
}
