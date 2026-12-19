import React from 'react';
import { screen, fireEvent, cleanup } from '@testing-library/react-native';
import DoorScanScreen from '../../app/door/[eventId]/index';
import { VINYL_EVENT_ID, resetMockDoor } from '../../mocks/ticket-door';
import { resetMockPermissions } from '../../mocks/permissions';
import { renderWith } from '../../../test/detailHarness';
import { ASKABLE, DENIED, requestPermission, resetCamera, setPermission } from '../../../test/doorCameraMock';
import { settle, useDoorClock } from '../../../test/doorHarness';

const mockPush = jest.fn();
jest.mock('expo-camera', () => jest.requireActual('../../../test/doorCameraMock'));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useLocalSearchParams: () => ({ eventId: 'e1500000-0000-4000-8000-000000000002' }),
    useRouter: () => ({ push: (...args: unknown[]) => mockPush(...args), back: jest.fn(), replace: jest.fn() }),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

const TITLE = 'แอปยังไม่ได้รับสิทธิ์ใช้กล้อง';
const LINE = 'เปิดสิทธิ์กล้องในการตั้งค่าเครื่อง หรือพิมพ์รหัสแทน';

describe('door camera permission (BRIEF-148 AC 9)', () => {
  beforeEach(() => {
    useDoorClock();
    mockPush.mockClear();
    resetMockDoor();
    resetMockPermissions();
    resetCamera();
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
  });

  it('permission not loaded yet: a spinner in the camera area and no camera', async () => {
    setPermission(null);
    await renderWith(<DoorScanScreen />);
    await settle();
    expect(screen.getByTestId('door-camera-loading')).toBeTruthy();
    expect(screen.queryByTestId('door-camera')).toBeNull();
  });

  it('refused for good: the alert, พิมพ์รหัสแทน opens the type screen, พิมพ์รหัส is hidden, nothing is asked', async () => {
    setPermission(DENIED);
    await renderWith(<DoorScanScreen />);
    await settle();
    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.getByText(LINE)).toBeTruthy();
    expect(screen.queryByText('พิมพ์รหัส')).toBeNull();
    expect(screen.queryByTestId('door-camera')).toBeNull();
    expect(requestPermission).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('พิมพ์รหัสแทน'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/door/[eventId]/type', params: { eventId: VINYL_EVENT_ID } });
  });

  it('not asked yet: asked once on entry, then the same alert when refused', async () => {
    setPermission(ASKABLE, DENIED);
    await renderWith(<DoorScanScreen />);
    await settle();
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.getByText(LINE)).toBeTruthy();
  });
});
