import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import {
  PUSH_CHANNEL_ID,
  PUSH_ENABLED_KEY,
  configureForegroundHandler,
  disablePush,
  enablePush,
  getPushPreference,
  isPushAvailable,
  skipPush,
  syncPushRegistration,
} from '../../../lib/push/push';
import * as pushApi from '../../../lib/api/push';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  setNotificationHandler: jest.fn(),
  AndroidImportance: { HIGH: 4 },
}));
jest.mock('../../../lib/api/push', () => ({
  registerPushToken: jest.fn(async () => undefined),
  unregisterPushToken: jest.fn(async () => undefined),
}));

const notifications = jest.mocked(Notifications);
const api = jest.mocked(pushApi);
const TOKEN = 'ExponentPushToken[abc]';
const granted = { granted: true, canAskAgain: true, status: 'granted' } as never;
const undetermined = { granted: false, canAskAgain: true, status: 'undetermined' } as never;
const denied = { granted: false, canAskAgain: false, status: 'denied' } as never;

beforeEach(async () => {
  jest.clearAllMocks();
  await SecureStore.deleteItemAsync(PUSH_ENABLED_KEY);
  notifications.getPermissionsAsync.mockResolvedValue(granted);
  notifications.getExpoPushTokenAsync.mockResolvedValue({ type: 'expo', data: TOKEN });
});

describe('enablePush (AC-1)', () => {
  it('permission granted → one PUT with the Expo token, preference on', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(undetermined);
    notifications.requestPermissionsAsync.mockResolvedValue(granted);
    await expect(enablePush()).resolves.toBe('enabled');
    expect(api.registerPushToken).toHaveBeenCalledTimes(1);
    expect(api.registerPushToken).toHaveBeenCalledWith({ token: TOKEN, platform: expect.stringMatching(/ios|android/) });
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith(PUSH_CHANNEL_ID, expect.anything());
    await expect(getPushPreference()).resolves.toBe('on');
  });

  it('permission refused → no token, no PUT, preference off', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(denied);
    notifications.requestPermissionsAsync.mockResolvedValue(denied);
    await expect(enablePush()).resolves.toBe('denied');
    expect(api.registerPushToken).not.toHaveBeenCalled();
    await expect(getPushPreference()).resolves.toBe('off');
  });

  it('"later" → no OS prompt, preference off (asked again only from อื่นๆ)', async () => {
    await expect(getPushPreference()).resolves.toBe('unset');
    await skipPush();
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    await expect(getPushPreference()).resolves.toBe('off');
  });
});

describe('syncPushRegistration (AC-2, AC-3)', () => {
  it('on + permission kept → one PUT, no prompt', async () => {
    await SecureStore.setItemAsync(PUSH_ENABLED_KEY, 'true');
    await syncPushRegistration();
    expect(api.registerPushToken).toHaveBeenCalledTimes(1);
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('off or unset → no PUT', async () => {
    await syncPushRegistration();
    await SecureStore.setItemAsync(PUSH_ENABLED_KEY, 'false');
    await syncPushRegistration();
    expect(api.registerPushToken).not.toHaveBeenCalled();
  });

  it('on but permission revoked in OS settings → no PUT, no prompt', async () => {
    await SecureStore.setItemAsync(PUSH_ENABLED_KEY, 'true');
    notifications.getPermissionsAsync.mockResolvedValue(denied);
    await syncPushRegistration();
    expect(api.registerPushToken).not.toHaveBeenCalled();
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('disablePush (AC-3)', () => {
  it('one DELETE of this device token, preference off', async () => {
    await SecureStore.setItemAsync(PUSH_ENABLED_KEY, 'true');
    await disablePush();
    expect(api.unregisterPushToken).toHaveBeenCalledTimes(1);
    expect(api.unregisterPushToken).toHaveBeenCalledWith(TOKEN);
    await expect(getPushPreference()).resolves.toBe('off');
  });
});

describe('foreground + build gate (AC-6, AC-8)', () => {
  it('foreground notifications show no OS banner or list entry', async () => {
    configureForegroundHandler();
    const handler = notifications.setNotificationHandler.mock.calls[0]?.[0];
    const behavior = await handler?.handleNotification({} as never);
    expect(behavior).toMatchObject({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false });
  });

  it('mocks mode disables push', () => {
    expect(process.env.EXPO_PUBLIC_USE_MOCKS).toBe('1');
    expect(isPushAvailable()).toBe(false);
  });
});
