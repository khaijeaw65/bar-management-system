import React from 'react';
import { screen, fireEvent, cleanup, act } from '@testing-library/react-native';
import DoorEventsScreen from '../../app/door/index';
import DoorScanScreen from '../../app/door/[eventId]/index';
import DoorTypeScreen from '../../app/door/[eventId]/type';
import * as meApi from '../../lib/api/me';
import { resetMockDoor, setMockDoorFailure } from '../../mocks/ticket-door';
import { resetMockPermissions, setMockPermissions } from '../../mocks/permissions';
import { renderWith } from '../../../test/detailHarness';
import { resetCamera, scan } from '../../../test/doorCameraMock';
import { settle, useDoorClock } from '../../../test/doorHarness';

const mockReplace = jest.fn();
jest.mock('expo-camera', () => jest.requireActual('../../../test/doorCameraMock'));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useLocalSearchParams: () => ({ eventId: 'e1500000-0000-4000-8000-000000000002' }),
    useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: (...args: unknown[]) => mockReplace(...args) }),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

const LINE = 'ต้องใช้สิทธิ์ ตรวจตั๋ว (ticket:check_in) · มีเฉพาะพนักงานที่ได้รับมอบหมายและผู้จัดการ · บอกผู้จัดการให้เพิ่มสิทธิ์ แล้วเปิดแอปใหม่';

describe('door denied state (BRIEF-148 AC 11)', () => {
  beforeEach(() => {
    useDoorClock();
    mockReplace.mockClear();
    resetMockDoor();
    resetMockPermissions();
    resetCamera();
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each([
    ['event list', DoorEventsScreen],
    ['scan', DoorScanScreen],
    ['type code', DoorTypeScreen],
  ])('%s without ticket:check_in shows the denied copy and the way back', async (_name, Screen) => {
    setMockPermissions(['orders:read']);
    await renderWith(<Screen />);
    await settle();
    expect(screen.getByText('ตรวจตั๋ว')).toBeTruthy();
    expect(screen.getByText('คุณยังตรวจตั๋วไม่ได้')).toBeTruthy();
    expect(screen.getByText(LINE)).toBeTruthy();
    await fireEvent.press(screen.getByText('กลับไปหน้าอื่นๆ'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/more');
  });

  it('a 403 on check-in refetches the permissions once and shows the denied state', async () => {
    const permsSpy = jest.spyOn(meApi, 'getMyPermissions');
    setMockDoorFailure('FORBIDDEN');
    await renderWith(<DoorScanScreen />);
    await settle();
    const before = permsSpy.mock.calls.length;
    await act(async () => {
      scan('A2B3C4');
    });
    await settle();
    expect(permsSpy.mock.calls.length - before).toBe(1);
    expect(screen.getByText('คุณยังตรวจตั๋วไม่ได้')).toBeTruthy();
  });
});
