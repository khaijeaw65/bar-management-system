import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import { HeroUINativeProvider } from 'heroui-native';
import NotificationsOnboarding from '../../app/notifications-onboarding';
import * as push from '../../lib/push/push';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('../../lib/push/push', () => ({
  enablePush: jest.fn(async () => 'enabled'),
  skipPush: jest.fn(async () => undefined),
}));

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

async function renderScreen() {
  return await render(
    <HeroUINativeProvider>
      <NotificationsOnboarding />
    </HeroUINativeProvider>,
  );
}

describe('notifications onboarding (AC-1)', () => {
  it('"เปิดการแจ้งเตือน" asks permission once, then goes to the app', async () => {
    await renderScreen();
    fireEvent.press(screen.getByTestId('push-enable')); // the heading carries the same words (CD-08)
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/orders'));
    expect(push.enablePush).toHaveBeenCalledTimes(1);
    expect(push.skipPush).not.toHaveBeenCalled();
  });

  it('"ไว้ทีหลัง" skips without the OS prompt', async () => {
    await renderScreen();
    fireEvent.press(screen.getByText('ไว้ทีหลัง'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/orders'));
    expect(push.skipPush).toHaveBeenCalledTimes(1);
    expect(push.enablePush).not.toHaveBeenCalled();
  });
});
