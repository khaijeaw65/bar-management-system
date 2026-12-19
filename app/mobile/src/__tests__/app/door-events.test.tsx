import React from 'react';
import { screen, fireEvent, cleanup } from '@testing-library/react-native';
import DoorEventsScreen from '../../app/door/index';
import { JAZZ_EVENT_ID, VINYL_EVENT_ID, resetMockDoor, setMockDoorEvents } from '../../mocks/ticket-door';
import { resetMockPermissions } from '../../mocks/permissions';
import { renderWith } from '../../../test/detailHarness';
import { settle, useDoorClock } from '../../../test/doorHarness';

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: (...args: unknown[]) => mockPush(...args), back: () => mockBack(), replace: jest.fn() }),
}));

describe('door event list (BRIEF-148 AC 3)', () => {
  beforeEach(() => {
    useDoorClock();
    mockPush.mockClear();
    mockBack.mockClear();
    resetMockDoor();
    resetMockPermissions();
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
  });

  it('shows header, title, both events with times, sold counts and badges; a row opens its scan screen', async () => {
    await renderWith(<DoorEventsScreen />);
    expect(screen.getByTestId('door-events-loading')).toBeTruthy();
    await settle();
    expect(screen.getByLabelText('ย้อนกลับ')).toBeTruthy();
    expect(screen.getByText('ตรวจตั๋ว')).toBeTruthy();
    expect(screen.getByText('เลือกงานที่จะตรวจ')).toBeTruthy();
    expect(screen.getByText('Vinyl Night vol.3')).toBeTruthy();
    expect(screen.getByText('ส. 12 ธ.ค. · 20:00 · ขาย 80 ใบ')).toBeTruthy();
    expect(screen.getByText('คืนนี้')).toBeTruthy();
    expect(screen.getByText('Jazz & Gin')).toBeTruthy();
    expect(screen.getByText('ส. 19 ธ.ค. · 20:00 · ขาย 34 ใบ')).toBeTruthy();
    expect(screen.getByText('ยังไม่ถึง')).toBeTruthy();

    await fireEvent.press(screen.getByText('Jazz & Gin'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/door/[eventId]', params: { eventId: JAZZ_EVENT_ID } });
    await fireEvent.press(screen.getByText('Vinyl Night vol.3'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/door/[eventId]', params: { eventId: VINYL_EVENT_ID } });
    await fireEvent.press(screen.getByLabelText('ย้อนกลับ'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('empty list shows the empty copy', async () => {
    setMockDoorEvents([]);
    await renderWith(<DoorEventsScreen />);
    await settle();
    expect(screen.getByText('ยังไม่มีงานขายตั๋วที่ตรวจได้')).toBeTruthy();
  });

  it('error shows the retry; ลองอีกครั้ง loads the list again', async () => {
    setMockDoorEvents('error');
    await renderWith(<DoorEventsScreen />);
    await settle();
    expect(screen.getByText('โหลดรายการงานไม่สำเร็จ')).toBeTruthy();

    resetMockDoor();
    await fireEvent.press(screen.getByText('ลองอีกครั้ง'));
    await settle();
    expect(screen.getByText('Vinyl Night vol.3')).toBeTruthy();
    expect(screen.queryByText('โหลดรายการงานไม่สำเร็จ')).toBeNull();
  });
});
