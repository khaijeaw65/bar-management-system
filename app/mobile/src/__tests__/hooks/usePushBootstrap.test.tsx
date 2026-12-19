import React from 'react';
import { render, waitFor, cleanup } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { usePushBootstrap } from '../../hooks/usePushBootstrap';
import * as push from '../../lib/push/push';
import * as tapRouting from '../../lib/push/tap-routing';

const mockRouter = { replace: jest.fn(), push: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('expo-notifications', () => ({
  getLastNotificationResponseAsync: jest.fn(async () => null),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('../../lib/push/push', () => ({
  isPushAvailable: jest.fn(() => true),
  getPushPreference: jest.fn(),
  syncPushRegistration: jest.fn(async () => undefined),
  configureForegroundHandler: jest.fn(),
}));
jest.mock('../../lib/push/tap-routing', () => ({ handlePushResponse: jest.fn(async () => undefined) }));

const pushMock = jest.mocked(push);
const notifications = jest.mocked(Notifications);

function Probe({ signedIn }: { signedIn: boolean }) {
  usePushBootstrap(signedIn);
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
  pushMock.isPushAvailable.mockReturnValue(true);
});
afterEach(cleanup);

describe('usePushBootstrap', () => {
  it('first run (unset) → onboarding screen, no sync (AC-1)', async () => {
    pushMock.getPushPreference.mockResolvedValue('unset');
    await render(<Probe signedIn />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/notifications-onboarding'));
    expect(pushMock.syncPushRegistration).not.toHaveBeenCalled();
  });

  it('later starts (on or off) → sync once, no onboarding (AC-2)', async () => {
    pushMock.getPushPreference.mockResolvedValue('on');
    await render(<Probe signedIn />);
    await waitFor(() => expect(pushMock.syncPushRegistration).toHaveBeenCalledTimes(1));
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('cold start from a tap → routes that response once (AC-5)', async () => {
    pushMock.getPushPreference.mockResolvedValue('on');
    const response = { notification: { request: { identifier: 'n1', content: { data: {} } } } } as never;
    notifications.getLastNotificationResponseAsync.mockResolvedValueOnce(response);
    await render(<Probe signedIn />);
    await waitFor(() => expect(tapRouting.handlePushResponse).toHaveBeenCalledTimes(1));
    expect(tapRouting.handlePushResponse).toHaveBeenCalledWith(response, mockRouter);
  });

  it('signed out, or mocks mode → nothing runs (AC-8)', async () => {
    await render(<Probe signedIn={false} />);
    pushMock.isPushAvailable.mockReturnValue(false);
    await render(<Probe signedIn />);
    expect(pushMock.getPushPreference).not.toHaveBeenCalled();
    expect(notifications.addNotificationResponseReceivedListener).not.toHaveBeenCalled();
  });
});
