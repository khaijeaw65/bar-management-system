import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { HeroUINativeProvider } from 'heroui-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MoreScreen from '../../app/(tabs)/more';
import { signIn, resetSession } from '../../lib/auth/session';
import { saveTokens, clearTokens } from '../../lib/auth/token-storage';
import * as authApi from '../../lib/api/auth';
import * as push from '../../lib/push/push';

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('../../lib/push/push', () => ({
  isPushAvailable: jest.fn(() => true),
  getPushPreference: jest.fn(),
  enablePush: jest.fn(async () => 'enabled'),
  disablePush: jest.fn(async () => undefined),
  unregisterPushForLogout: jest.fn(async () => undefined),
}));

const pushMock = jest.mocked(push);

async function renderMore() {
  // The screen now also reads door access / tonight's events (merged from main), which need a QueryClient.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <MoreScreen />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

beforeEach(async () => {
  resetSession();
  await clearTokens();
  await signIn({ delayMs: 0 });
  pushMock.getPushPreference.mockResolvedValue('on');
});

afterEach(async () => {
  cleanup();
  await clearTokens();
  resetSession();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe('อื่นๆ › การแจ้งเตือน (AC-3)', () => {
  it('shows เปิดอยู่; tapping turns it off with one DELETE', async () => {
    await renderMore();
    expect(await screen.findByText('เปิดอยู่')).toBeTruthy();
    fireEvent.press(screen.getByTestId('push-toggle'));
    await waitFor(() => expect(screen.getByText('ปิดอยู่')).toBeTruthy());
    expect(pushMock.disablePush).toHaveBeenCalledTimes(1);
  });

  it('off → on registers again', async () => {
    pushMock.getPushPreference.mockResolvedValue('off');
    await renderMore();
    expect(await screen.findByText('ปิดอยู่')).toBeTruthy();
    fireEvent.press(screen.getByTestId('push-toggle'));
    await waitFor(() => expect(screen.getByText('เปิดอยู่')).toBeTruthy());
    expect(pushMock.enablePush).toHaveBeenCalledTimes(1);
  });

  it('OS permission refused → stays ปิดอยู่', async () => {
    pushMock.getPushPreference.mockResolvedValue('off');
    pushMock.enablePush.mockResolvedValueOnce('denied');
    await renderMore();
    await screen.findByText('ปิดอยู่');
    fireEvent.press(screen.getByTestId('push-toggle'));
    await waitFor(() => expect(pushMock.enablePush).toHaveBeenCalled());
    expect(screen.getByText('ปิดอยู่')).toBeTruthy();
  });
});

describe('logout (AC-4)', () => {
  async function confirmLogout() {
    const alertSpy = jest.spyOn(Alert, 'alert');
    await renderMore();
    fireEvent.press(screen.getByText('ออกจากระบบ'));
    const buttons = alertSpy.mock.calls[0]?.[2];
    buttons?.find((b) => b.text === 'ออกจากระบบ')?.onPress?.();
  }

  it('removes the push token before the auth logout', async () => {
    await saveTokens({ accessToken: 'a', refreshToken: 'r' });
    const order: string[] = [];
    pushMock.unregisterPushForLogout.mockImplementation(async () => {
      order.push('push');
    });
    jest.spyOn(authApi, 'logout').mockImplementation(async () => {
      order.push('logout');
      return { ok: true };
    });
    await confirmLogout();
    await waitFor(() => expect(order).toEqual(['push', 'logout']));
  });

  it('a failed token DELETE still logs out', async () => {
    await saveTokens({ accessToken: 'a', refreshToken: 'r' });
    pushMock.unregisterPushForLogout.mockRejectedValue(new Error('offline'));
    const logout = jest.spyOn(authApi, 'logout').mockResolvedValue({ ok: true });
    await confirmLogout();
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });
});
