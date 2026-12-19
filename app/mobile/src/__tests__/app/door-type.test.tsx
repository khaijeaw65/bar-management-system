import React from 'react';
import { screen, fireEvent, cleanup } from '@testing-library/react-native';
import DoorTypeScreen from '../../app/door/[eventId]/type';
import * as doorApi from '../../lib/api/ticket-door';
import { VINYL_EVENT_ID, resetMockDoor } from '../../mocks/ticket-door';
import { resetMockPermissions } from '../../mocks/permissions';
import { renderWith } from '../../../test/detailHarness';
import { settle, useDoorClock } from '../../../test/doorHarness';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ eventId: 'e1500000-0000-4000-8000-000000000002' }),
  useRouter: () => ({ push: jest.fn(), back: () => mockBack(), replace: jest.fn() }),
}));

let checkInSpy: jest.SpyInstance;

describe('door type-code screen (BRIEF-148 AC 10)', () => {
  beforeEach(() => {
    useDoorClock();
    mockBack.mockClear();
    resetMockDoor();
    resetMockPermissions();
    checkInSpy = jest.spyOn(doorApi, 'checkInTicket');
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('shows the header, title, hint and the labelled input', async () => {
    await renderWith(<DoorTypeScreen />);
    await settle();
    expect(screen.getByText('ตรวจตั๋ว · สแกน')).toBeTruthy();
    expect(screen.getByText('พิมพ์รหัส 6 ตัว')).toBeTruthy();
    expect(screen.getByText('ตัวพิมพ์ใหญ่อัตโนมัติ · รหัสไม่มี I, O, 0, 1')).toBeTruthy();
    expect(screen.getByLabelText('รหัสตั๋ว')).toBeTruthy();
    expect(screen.getByPlaceholderText('เช่น K7Q2MD')).toBeTruthy();
  });

  it('upper-cases the typed code, checks it once, shows the card, closes it after 2 s and clears the input', async () => {
    await renderWith(<DoorTypeScreen />);
    await settle();
    const input = screen.getByLabelText('รหัสตั๋ว');
    await fireEvent.changeText(input, 'k7q2md');
    expect(screen.getByLabelText('รหัสตั๋ว').props.value).toBe('K7Q2MD');
    await fireEvent.press(screen.getByText('ตรวจ'));
    await settle();
    expect(checkInSpy).toHaveBeenCalledTimes(1);
    expect(checkInSpy).toHaveBeenCalledWith({ eventId: VINYL_EVENT_ID, code: 'K7Q2MD' });
    expect(screen.getByText('ใช้ได้')).toBeTruthy();
    expect(screen.getByText('คุณบี · ใบที่ 2 / 2')).toBeTruthy();

    await settle(2000);
    expect(screen.queryByText('ใช้ได้')).toBeNull();
    expect(screen.getByLabelText('รหัสตั๋ว').props.value).toBe('');
  });

  it('สแกนใบถัดไป closes a non-valid card on this screen', async () => {
    await renderWith(<DoorTypeScreen />);
    await settle();
    await fireEvent.changeText(screen.getByLabelText('รหัสตั๋ว'), 'K7Q2NX');
    await fireEvent.press(screen.getByText('ตรวจ'));
    await settle();
    expect(screen.getByText('ไม่พบ')).toBeTruthy();
    await settle(5000);
    expect(screen.getByText('ไม่พบ')).toBeTruthy();
    await fireEvent.press(screen.getByText('สแกนใบถัดไป'));
    expect(screen.queryByText('ไม่พบ')).toBeNull();
  });

  it('a short code shows the inline error and sends nothing', async () => {
    await renderWith(<DoorTypeScreen />);
    await settle();
    await fireEvent.changeText(screen.getByLabelText('รหัสตั๋ว'), 'AB1');
    await fireEvent.press(screen.getByText('ตรวจ'));
    await settle();
    expect(screen.getByText('รหัสตั๋วต้องมี 6 ตัว')).toBeTruthy();
    expect(checkInSpy).not.toHaveBeenCalled();
  });

  it('กลับไปสแกน goes back', async () => {
    await renderWith(<DoorTypeScreen />);
    await settle();
    await fireEvent.press(screen.getByText('กลับไปสแกน'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
