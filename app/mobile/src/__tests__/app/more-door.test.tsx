import React from 'react';
import { screen, fireEvent, cleanup } from '@testing-library/react-native';
import MoreScreen from '../../app/(tabs)/more';
import { signIn, resetSession } from '../../lib/auth/session';
import { clearTokens } from '../../lib/auth/token-storage';
import * as meApi from '../../lib/api/me';
import { resetMockPermissions, setMockPermissions } from '../../mocks/permissions';
import { JAZZ_EVENT_ID, MOCK_DOOR_EVENTS, VINYL_EVENT_ID, resetMockDoor, setMockDoorEvents } from '../../mocks/ticket-door';
import { renderWith } from '../../../test/detailHarness';
import { settle, useDoorClock } from '../../../test/doorHarness';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: (...args: unknown[]) => mockPush(...args) }),
}));

const CARD_HINT = 'คืนนี้มีงานขายตั๋ว';

describe('MoreScreen door entry (BRIEF-148 AC 1–2)', () => {
  beforeEach(async () => {
    useDoorClock();
    resetSession();
    await clearTokens();
    mockPush.mockClear();
    resetMockDoor();
    resetMockPermissions();
    await signIn({ delayMs: 0 });
  });

  afterEach(async () => {
    cleanup();
    jest.useRealTimers();
    jest.restoreAllMocks();
    await clearTokens();
    resetSession();
  });

  it('AC 1: with ticket:check_in shows the shortcut card and the row; staff card and logout stay', async () => {
    await renderWith(<MoreScreen />);
    await settle();
    expect(screen.getByText(CARD_HINT)).toBeTruthy();
    expect(screen.getByText('เข้างาน 72 / 80')).toBeTruthy();
    expect(screen.getByText('ตรวจตั๋ว · Vinyl Night vol.3')).toBeTruthy();
    expect(screen.getByText('ตรวจตั๋ว')).toBeTruthy();
    expect(screen.getByText('สแกน QR ตั๋วที่ประตู')).toBeTruthy();
    expect(screen.getByText('บีม')).toBeTruthy();
    expect(screen.getByText('ออกจากระบบ')).toBeTruthy();

    await fireEvent.press(screen.getByText('เปิดกล้องตรวจตั๋ว'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/door/[eventId]', params: { eventId: VINYL_EVENT_ID } });
    await fireEvent.press(screen.getByText('ตรวจตั๋ว'));
    expect(mockPush).toHaveBeenLastCalledWith('/door');
  });

  it('AC 2: without ticket:check_in there is no card and no row', async () => {
    setMockPermissions(['orders:read']);
    await renderWith(<MoreScreen />);
    await settle();
    expect(screen.queryByText(CARD_HINT)).toBeNull();
    expect(screen.queryByText('ตรวจตั๋ว')).toBeNull();
    expect(screen.getByText('ออกจากระบบ')).toBeTruthy();
  });

  it('AC 2: with the code but no event tonight shows the row only', async () => {
    const jazz = MOCK_DOOR_EVENTS.find((e) => e.id === JAZZ_EVENT_ID);
    if (!jazz) throw new Error('jazz fixture missing');
    setMockDoorEvents([jazz]);
    await renderWith(<MoreScreen />);
    await settle();
    expect(screen.queryByText(CARD_HINT)).toBeNull();
    expect(screen.getByText('ตรวจตั๋ว')).toBeTruthy();
  });

  it('AC 2: while permissions still load there is no card and no row', async () => {
    jest.spyOn(meApi, 'getMyPermissions').mockReturnValue(new Promise(() => undefined));
    await renderWith(<MoreScreen />);
    await settle();
    expect(screen.queryByText(CARD_HINT)).toBeNull();
    expect(screen.queryByText('ตรวจตั๋ว')).toBeNull();
  });
});
