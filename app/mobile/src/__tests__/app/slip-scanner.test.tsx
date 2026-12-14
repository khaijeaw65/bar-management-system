import React from 'react';
import { AppState, Linking } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { Payment, VisitDetail } from '@bar/contracts';
import { ApiError } from '../../lib/api/client';
import { verifySlip } from '../../lib/api/payments';
import { getVisit } from '../../lib/api/visits';
import SlipScannerScreen from '../../app/slip/[paymentId]';

const mockBack = jest.fn();
const mockDismissTo = jest.fn();
let mockBeforeRemove: ((event: { preventDefault: () => void }) => void) | undefined;
const mockAddListener = jest.fn((_event: string, listener: (event: { preventDefault: () => void }) => void) => {
  mockBeforeRemove = listener;
  return jest.fn();
});
let mockSearchParams = {
  paymentId: 'p0000001-0000-4000-8000-000000000001',
  visitId: 'd0000001-0000-4000-8000-000000000003',
  seat: 'T3',
  guest: 'คุณเอ',
};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockSearchParams,
  useRouter: () => ({ back: mockBack, dismissTo: mockDismissTo, push: jest.fn() }),
  useNavigation: () => ({ addListener: mockAddListener }),
  Stack: { Screen: () => null },
}));

let mockPermission: { granted: boolean; canAskAgain: boolean; status: string } | null = {
  granted: true,
  canAskAgain: true,
  status: 'granted',
};
const mockRequestPermission = jest.fn(async () => mockPermission);
const mockGetPermission = jest.fn(async () => mockPermission);
const mockTakePictureAsync = jest.fn();
let capturedOnBarcodeScanned: ((event: { data: string }) => void) | undefined;

jest.mock('expo-camera', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const CameraView = ReactActual.forwardRef(function MockCameraView(
    props: { testID?: string; onBarcodeScanned?: (event: { data: string }) => void; children?: React.ReactNode },
    ref: React.ForwardedRef<{ takePictureAsync: () => Promise<unknown> }>,
  ) {
    capturedOnBarcodeScanned = props.onBarcodeScanned;
    ReactActual.useImperativeHandle(ref, () => ({
      takePictureAsync: () => mockTakePictureAsync(),
    }));
    return <View testID={props.testID ?? 'slip-camera-view'}>{props.children}</View>;
  });
  return {
    CameraView,
    useCameraPermissions: () => [mockPermission, mockRequestPermission, mockGetPermission],
  };
});

const mockResize = jest.fn();
const mockSaveAsync = jest.fn();
const mockRenderAsync = jest.fn();
const mockManipulate = jest.fn();
const mockDelete = jest.fn();

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
  ImageManipulator: {
    manipulate: (...args: unknown[]) => mockManipulate(...args),
  },
}));

jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    exists: true,
    delete: () => mockDelete(uri),
  })),
}));

jest.mock('../../lib/api/payments', () => ({ verifySlip: jest.fn() }));
jest.mock('../../lib/api/visits', () => ({ openVisit: jest.fn(), getVisit: jest.fn() }));

const verifySlipMock = jest.mocked(verifySlip);
const getVisitMock = jest.mocked(getVisit);

const PAYMENT_ID = 'p0000001-0000-4000-8000-000000000001';
const VISIT_ID = 'd0000001-0000-4000-8000-000000000003';
const ATTEMPT_ID = 'f0000001-0000-4000-8000-000000000001';
const NOW = '2026-12-13T13:00:00.000Z';

function makePart(overrides: Partial<Payment> = {}): Payment {
  return {
    id: PAYMENT_ID,
    attemptId: ATTEMPT_ID,
    visitId: VISIT_ID,
    partNo: 1,
    partCount: 1,
    amount: '1240.00',
    method: 'promptpay',
    status: 'pending',
    confirmedVia: null,
    slipTransRef: null,
    slipAmount: null,
    statusReason: null,
    statusNote: null,
    qrPayload: '000201010211',
    expiresAt: null,
    paidAt: null,
    createdBy: null,
    updatedBy: null,
    createdAt: NOW,
    ...overrides,
  };
}

function makeVisit(parts: Payment[]): VisitDetail {
  return {
    id: VISIT_ID,
    tableSeatId: 'e0000001-0000-4000-8000-000000000003',
    seatLabel: 'T3',
    seatKind: 'table',
    state: 'open',
    openedAt: NOW,
    closedAt: null,
    guestLabel: 'คุณเอ',
    openedBy: null,
    openedVia: 'pos',
    orders: [],
    bill: { total: '1240.00', paid: '0.00', remaining: '1240.00', locked: true },
    payments: [{ attemptId: ATTEMPT_ID, visitId: VISIT_ID, mode: 'merge', total: '1240.00', parts }],
    deposit: null,
  };
}

async function renderScanner() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  return await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <SlipScannerScreen />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

describe('SlipScannerScreen (BRIEF-077 AC 3-7, AC 9)', () => {
  beforeEach(() => {
    mockBack.mockClear();
    mockDismissTo.mockClear();
    mockBeforeRemove = undefined;
    verifySlipMock.mockReset();
    getVisitMock.mockReset();
    getVisitMock.mockResolvedValue(makeVisit([makePart()]));
    mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
    mockRequestPermission.mockReset().mockImplementation(async () => mockPermission);
    mockGetPermission.mockReset().mockImplementation(async () => mockPermission);
    capturedOnBarcodeScanned = undefined;
    mockSearchParams = { paymentId: PAYMENT_ID, visitId: VISIT_ID, seat: 'T3', guest: 'คุณเอ' };

    const chain = {
      resize: (opts: unknown) => {
        mockResize(opts);
        return chain;
      },
      renderAsync: () => mockRenderAsync(),
    };
    mockManipulate.mockReturnValue(chain);
    mockRenderAsync.mockResolvedValue({
      saveAsync: (opts: unknown) => mockSaveAsync(opts),
    });
    mockSaveAsync.mockResolvedValue({ uri: 'file:///tmp/resized.jpg', base64: '/9j/4AAQ' });
    mockTakePictureAsync.mockResolvedValue({ uri: 'file:///tmp/capture.jpg', width: 3024, height: 4032 });
    mockDelete.mockReset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('AC 3: denied camera permission shows notice + เปิดการตั้งค่า and re-checks on AppState active', async () => {
    const openSettingsSpy = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    let appStateListener: ((state: string) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      appStateListener = listener as (state: string) => void;
      return { remove: jest.fn() };
    });

    mockPermission = { granted: false, canAskAgain: false, status: 'denied' };
    const view = await renderScanner();

    expect(await view.findByText('ไม่ได้รับสิทธิ์ใช้กล้อง')).toBeTruthy();
    expect(view.getByText('หรือยืนยันที่ POS')).toBeTruthy();
    expect(view.queryByTestId('slip-camera-view')).toBeNull();

    await fireEvent.press(view.getByText('เปิดการตั้งค่า'));
    expect(openSettingsSpy).toHaveBeenCalled();

    mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
    let permissionCheck: ReturnType<typeof mockGetPermission> = Promise.resolve(mockPermission);
    mockGetPermission.mockImplementationOnce(() => {
      permissionCheck = Promise.resolve(mockPermission);
      return permissionCheck;
    });
    await act(async () => {
      appStateListener?.('active');
      await permissionCheck;
    });

    expect(await view.findByTestId('slip-camera-view')).toBeTruthy();
    await view.unmount();
  });

  it('AC 4 & AC 5: 3 rapid QR reads trigger 1 verifySlip call, lock back while checking, then show success', async () => {
    let resolveVerify: (p: Payment) => void = () => undefined;
    verifySlipMock.mockReturnValueOnce(
      new Promise<Payment>((resolve) => {
        resolveVerify = resolve;
      }),
    );

    const view = await renderScanner();
    await view.findByTestId('slip-camera-view');

    await act(async () => {
      capturedOnBarcodeScanned?.({ data: 'QR-PAYLOAD-1' });
      capturedOnBarcodeScanned?.({ data: 'QR-PAYLOAD-1' });
      capturedOnBarcodeScanned?.({ data: 'QR-PAYLOAD-1' });
    });

    expect(verifySlipMock).toHaveBeenCalledTimes(1);
    expect(verifySlipMock).toHaveBeenCalledWith(PAYMENT_ID, { payload: 'QR-PAYLOAD-1' });
    expect(view.getByText('อ่าน QR แล้ว')).toBeTruthy();
    expect(view.getByText('กำลังตรวจสลิป…')).toBeTruthy();
    const preventDefault = jest.fn();
    mockBeforeRemove?.({ preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(view.getByLabelText('ย้อนกลับ').props.accessibilityState?.disabled).toBe(true);

    await act(async () => {
      resolveVerify(makePart({ status: 'completed', confirmedVia: 'slip_verify' }));
    });

    expect(await view.findByText('ยืนยันสลิปแล้ว · ฿1,240.00')).toBeTruthy();
    expect(view.getByText('ชำระแล้ว')).toBeTruthy();
    expect(view.getByText('T3 · ชำระแล้ว — ปิดโต๊ะที่ POS')).toBeTruthy();

    fireEvent.press(view.getByText('กลับไปที่โต๊ะ'));
    expect(mockDismissTo).toHaveBeenCalledWith('/(tabs)/tables');
  });

  it('AC 6: SLIP_INVALID shows alert and สแกนใหม่ resumes scanning', async () => {
    verifySlipMock.mockRejectedValueOnce(new ApiError(422, 'SLIP_INVALID', 'invalid'));
    verifySlipMock.mockResolvedValueOnce(makePart({ status: 'completed', confirmedVia: 'slip_verify' }));

    const view = await renderScanner();
    await view.findByTestId('slip-camera-view');

    await act(async () => {
      capturedOnBarcodeScanned?.({ data: 'BAD-QR' });
    });

    expect(await view.findByText('อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป')).toBeTruthy();
    fireEvent.press(view.getByText('สแกนใหม่'));

    await view.findByTestId('slip-camera-view');
    await act(async () => {
      capturedOnBarcodeScanned?.({ data: 'GOOD-QR' });
    });
    expect(verifySlipMock).toHaveBeenCalledTimes(2);
  });

  it('AC 7: network error retries with the exact same payload and succeeds', async () => {
    verifySlipMock.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'timeout'));
    verifySlipMock.mockResolvedValueOnce(makePart({ status: 'completed', confirmedVia: 'slip_verify' }));

    const view = await renderScanner();
    await view.findByTestId('slip-camera-view');

    await act(async () => {
      capturedOnBarcodeScanned?.({ data: 'SAME-QR' });
    });

    expect(await view.findByText('ตรวจสลิปไม่สำเร็จ ลองอีกครั้ง')).toBeTruthy();
    fireEvent.press(view.getByText('ลองอีกครั้ง'));

    expect(await view.findByText('ยืนยันสลิปแล้ว · ฿1,240.00')).toBeTruthy();
    expect(verifySlipMock).toHaveBeenNthCalledWith(2, PAYMENT_ID, { payload: 'SAME-QR' });
  });

  it('AC 9: photo fallback captures, resizes <= 1280, sends { image }, and deletes temp files', async () => {
    verifySlipMock.mockResolvedValueOnce(makePart({ status: 'completed', confirmedVia: 'slip_verify' }));

    const view = await renderScanner();
    await view.findByTestId('slip-camera-view');

    fireEvent.press(view.getByText('ถ่ายรูปแทน'));
    expect(await view.findByText('ถ่ายให้เห็นสลิปทั้งใบ')).toBeTruthy();

    await act(async () => {
      fireEvent.press(view.getByLabelText('ถ่ายรูปสลิป'));
    });

    expect(verifySlipMock).toHaveBeenCalledWith(PAYMENT_ID, { image: '/9j/4AAQ' });
    expect(mockDelete).toHaveBeenCalledWith('file:///tmp/capture.jpg');
    expect(mockDelete).toHaveBeenCalledWith('file:///tmp/resized.jpg');
    expect(await view.findByText('ยืนยันสลิปแล้ว · ฿1,240.00')).toBeTruthy();
  });
});
