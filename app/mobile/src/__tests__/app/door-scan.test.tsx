import React from 'react';
import { screen, fireEvent, cleanup, act } from '@testing-library/react-native';
import DoorScanScreen from '../../app/door/[eventId]/index';
import * as doorApi from '../../lib/api/ticket-door';
import { VINYL_EVENT_ID, resetMockDoor, setMockDoorFailure } from '../../mocks/ticket-door';
import { resetMockPermissions } from '../../mocks/permissions';
import { renderWith } from '../../../test/detailHarness';
import { resetCamera, scan } from '../../../test/doorCameraMock';
import { settle, useDoorClock } from '../../../test/doorHarness';

jest.mock('expo-camera', () => jest.requireActual('../../../test/doorCameraMock'));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useLocalSearchParams: () => ({ eventId: 'e1500000-0000-4000-8000-000000000002' }),
    useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

let checkInSpy: jest.SpyInstance;
const sent = () => checkInSpy.mock.calls.map(([body]) => body);

async function openScan() {
  await renderWith(<DoorScanScreen />);
  await settle();
}

async function read(text: string, wait = 400) {
  await act(async () => {
    scan(text);
  });
  await settle(wait);
}

describe('door scan (BRIEF-148 AC 4–8, 12)', () => {
  beforeEach(() => {
    useDoorClock();
    resetMockDoor();
    resetMockPermissions();
    resetCamera();
    checkInSpy = jest.spyOn(doorApi, 'checkInTicket');
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('AC 4: header, event, counter, camera hint and the type-code button', async () => {
    await openScan();
    expect(screen.getByText('ตรวจตั๋ว · สแกน')).toBeTruthy();
    expect(screen.getByText('Vinyl Night vol.3')).toBeTruthy();
    expect(screen.getByText('เข้างาน 72 / 80')).toBeTruthy();
    expect(screen.getByTestId('door-camera')).toBeTruthy();
    expect(screen.getByText('เล็ง QR บนหน้าจอลูกค้า')).toBeTruthy();
    expect(screen.getByText('พิมพ์รหัส')).toBeTruthy();
  });

  it('AC 5: a read shows a spinner, one request, the valid card, the new counter, and closes after 2 s', async () => {
    await openScan();
    await act(async () => {
      scan('A2B3C4');
    });
    expect(screen.getByTestId('door-checking')).toBeTruthy();
    await settle();
    expect(sent()).toEqual([{ eventId: VINYL_EVENT_ID, code: 'A2B3C4' }]);
    expect(screen.queryByTestId('door-checking')).toBeNull();
    expect(screen.getByText('ใช้ได้')).toBeTruthy();
    expect(screen.getByText('A2B3C4')).toBeTruthy();
    expect(screen.getByText('คุณบี · ใบที่ 1 / 2')).toBeTruthy();
    expect(screen.getByText('เช็กอินแล้ว 20:14 · Vinyl Night vol.3 · อีก 1 ใบยังไม่เข้า')).toBeTruthy();
    expect(screen.getByText('ใบถัดไป (K7Q2MD)')).toBeTruthy();
    expect(screen.getByText('กลับไปสแกนใน 2 วิ')).toBeTruthy();
    expect(screen.getByText('เข้างาน 73 / 80')).toBeTruthy();

    await settle(2000);
    expect(screen.queryByText('ใช้ได้')).toBeNull();
    expect(screen.getByTestId('door-camera')).toBeTruthy();
  });

  it('AC 6: five fast reads make one request; the same text is ignored for 3 s after the card closes', async () => {
    await openScan();
    await act(async () => {
      for (let i = 0; i < 5; i += 1) scan('A2B3C4');
    });
    await settle();
    expect(checkInSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      scan('A2B3C4');
    });
    expect(checkInSpy).toHaveBeenCalledTimes(1);

    await settle(2000);
    await settle(1000);
    await act(async () => {
      scan('A2B3C4');
    });
    await settle();
    expect(checkInSpy).toHaveBeenCalledTimes(1);

    await settle(2500);
    await read('A2B3C4');
    expect(checkInSpy).toHaveBeenCalledTimes(2);
  });

  it('AC 7: ใบถัดไป checks the next code at once, shows its own card and restarts the 2 s timer', async () => {
    await openScan();
    await read('A2B3C4');
    await fireEvent.press(screen.getByText('ใบถัดไป (K7Q2MD)'));
    await settle();
    expect(sent()).toEqual([
      { eventId: VINYL_EVENT_ID, code: 'A2B3C4' },
      { eventId: VINYL_EVENT_ID, code: 'K7Q2MD' },
    ]);
    expect(screen.getByText('K7Q2MD')).toBeTruthy();
    expect(screen.getByText('คุณบี · ใบที่ 2 / 2')).toBeTruthy();
    expect(screen.queryByText(/^ใบถัดไป/)).toBeNull();

    await settle(1500);
    expect(screen.getByText('K7Q2MD')).toBeTruthy();
    await settle(700);
    expect(screen.queryByText('K7Q2MD')).toBeNull();
  });

  it('AC 8: the same ticket again shows ใช้แล้ว with the time and the staff name, and stays until สแกนใบถัดไป', async () => {
    await openScan();
    await read('A2B3C4');
    await settle(2000);
    await settle(3100);
    await read('A2B3C4');
    expect(screen.getByText('ใช้แล้ว')).toBeTruthy();
    expect(screen.getByText('ตั๋วนี้เข้างานไปแล้ว')).toBeTruthy();
    expect(screen.getByText('เช็กอิน 20:14 โดย แนน — ถ้าลูกค้ายืนยันว่ายังไม่เข้า ให้เรียกผู้จัดการ')).toBeTruthy();
    await settle(10000);
    expect(screen.getByText('ใช้แล้ว')).toBeTruthy();
    await fireEvent.press(screen.getByText('สแกนใบถัดไป'));
    expect(screen.queryByText('ใช้แล้ว')).toBeNull();
  });

  it('AC 8: a ticket of another event shows ผิดงาน with that event and date', async () => {
    await openScan();
    await read('P4X9TA');
    expect(screen.getByText('ผิดงาน')).toBeTruthy();
    expect(screen.getByText('ตั๋วของงานอื่น')).toBeTruthy();
    expect(screen.getByText('Vinyl Night vol.2 · ส. 14 พ.ย. 2569 — ใช้คืนนี้ไม่ได้')).toBeTruthy();
  });

  it('AC 8: an unknown code shows ไม่พบ', async () => {
    await openScan();
    await read('K7Q2NX');
    expect(screen.getByText('ไม่พบ')).toBeTruthy();
    expect(screen.getByText('ไม่พบรหัสนี้')).toBeTruthy();
    expect(screen.getByText('ตรวจตัวอักษรอีกครั้ง (รหัสไม่มี I, O, 0, 1) หรือกด พิมพ์รหัส')).toBeTruthy();
  });

  it('AC 8: a QR that is not a ticket code shows ไม่พบ with code — and sends nothing', async () => {
    await openScan();
    await read('https://example.com');
    expect(checkInSpy).not.toHaveBeenCalled();
    expect(screen.getByText('ไม่พบ')).toBeTruthy();
    expect(screen.getByText('—')).toBeTruthy();
  });

  it('AC 12: a network error shows ตรวจไม่สำเร็จ with the code and a way on', async () => {
    setMockDoorFailure('network');
    await openScan();
    await read('A2B3C4');
    expect(screen.getByText('ตรวจไม่สำเร็จ')).toBeTruthy();
    expect(screen.getByText('A2B3C4')).toBeTruthy();
    expect(screen.getByText('ลองอีกครั้ง')).toBeTruthy();
    expect(screen.getByText('สแกนใบถัดไป')).toBeTruthy();
  });
});
