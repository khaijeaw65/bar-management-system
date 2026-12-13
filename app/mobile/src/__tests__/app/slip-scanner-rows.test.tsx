import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { Payment, VisitDetail } from '@bar/contracts';
import { ApiError } from '../../lib/api/client';
import { verifySlip } from '../../lib/api/payments';
import { getVisit } from '../../lib/api/visits';
import { TABLES_KEY } from '../../hooks/useTables';
import SlipScannerScreen from '../../app/slip/[paymentId]';

// Brief §6 rows 5, 6, 7, 9 and CD-29 scanner·1 / ·5 not covered by the locked slip-scanner.test.tsx
// (audit round 1, #2, #8, #9). Mocks stay in this file (brief §2 *Test mocks*).
const PAYMENT_ID = 'c1000001-0000-4000-8000-000000000001';
const PART_2 = 'c1000001-0000-4000-8000-000000000002';
const VISIT_ID = 'd0000001-0000-4000-8000-000000000003';
const ATTEMPT_ID = 'f0000001-0000-4000-8000-000000000001';
const NOW = '2026-12-13T13:00:00.000Z';
const CAPTURE_FAILED = 'ถ่ายรูปไม่สำเร็จ — ลองใหม่หรือยืนยันที่ POS';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ paymentId: PAYMENT_ID, visitId: VISIT_ID, seat: 'T3', guest: 'คุณเอ' }),
  useRouter: () => ({ back: jest.fn(), dismissTo: jest.fn(), push: jest.fn() }),
  useNavigation: () => ({ addListener: jest.fn(() => jest.fn()) }),
  Stack: { Screen: () => null },
}));

let mockPermission: { granted: boolean; canAskAgain: boolean; status: string } | null = null;
const mockTakePictureAsync = jest.fn();
let capturedOnBarcodeScanned: ((event: { data: string }) => void) | undefined;

jest.mock('expo-camera', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const CameraView = ReactActual.forwardRef(function MockCameraView(
    props: { testID?: string; onBarcodeScanned?: (event: { data: string }) => void },
    ref: React.ForwardedRef<{ takePictureAsync: () => Promise<unknown> }>,
  ) {
    capturedOnBarcodeScanned = props.onBarcodeScanned;
    ReactActual.useImperativeHandle(ref, () => ({ takePictureAsync: () => mockTakePictureAsync() }));
    return <View testID={props.testID ?? 'slip-camera-view'} />;
  });
  return {
    CameraView,
    useCameraPermissions: () => [mockPermission, jest.fn(async () => mockPermission), jest.fn(async () => mockPermission)],
  };
});

const mockRenderAsync = jest.fn();
const mockDelete = jest.fn();
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
  ImageManipulator: {
    manipulate: () => {
      const chain = { resize: () => chain, renderAsync: () => mockRenderAsync() };
      return chain;
    },
  },
}));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((uri: string) => ({ uri, exists: true, delete: () => mockDelete(uri) })),
}));
jest.mock('../../lib/api/payments', () => ({ verifySlip: jest.fn() }));
jest.mock('../../lib/api/visits', () => ({ openVisit: jest.fn(), getVisit: jest.fn() }));

const verifySlipMock = jest.mocked(verifySlip);
const getVisitMock = jest.mocked(getVisit);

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
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  const view = await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <SlipScannerScreen />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
  return { view, invalidate };
}

async function scan(view: Awaited<ReturnType<typeof renderScanner>>['view'], data: string) {
  await view.findByTestId('slip-camera-view');
  await act(async () => {
    capturedOnBarcodeScanned?.({ data });
  });
}

async function shoot(view: Awaited<ReturnType<typeof renderScanner>>['view']) {
  await view.findByTestId('slip-camera-view');
  fireEvent.press(view.getByText('ถ่ายรูปแทน'));
  await view.findByText('ถ่ายให้เห็นสลิปทั้งใบ');
  await act(async () => {
    fireEvent.press(view.getByLabelText('ถ่ายรูปสลิป'));
  });
}

describe('SlipScannerScreen — rows beyond the lock (BRIEF-077 §6 rows 5, 6, 7, 9)', () => {
  beforeEach(() => {
    mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
    capturedOnBarcodeScanned = undefined;
    verifySlipMock.mockReset();
    getVisitMock.mockReset();
    getVisitMock.mockResolvedValue(makeVisit([makePart()]));
    mockTakePictureAsync.mockReset().mockResolvedValue({ uri: 'file:///tmp/capture.jpg', width: 3024, height: 4032 });
    mockRenderAsync.mockReset().mockResolvedValue({
      saveAsync: async () => ({ uri: 'file:///tmp/resized.jpg', base64: '/9j/PHOTO' }),
    });
    mockDelete.mockReset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('scanner·1 (audit #8): while camera permission loads — spinner text, no camera view', async () => {
    mockPermission = null;
    const { view } = await renderScanner();

    expect(await view.findByText('กำลังเปิดกล้อง…')).toBeTruthy();
    expect(view.getByTestId('slip-camera-starting')).toBeTruthy();
    expect(view.queryByTestId('slip-camera-view')).toBeNull();
  });

  it('scanner·5 (audit #9): checking shows the bank line; a photo shows ส่งรูปสลิปแล้ว', async () => {
    verifySlipMock.mockReturnValue(new Promise<Payment>(() => undefined));
    const { view } = await renderScanner();
    await shoot(view);

    expect(view.getByTestId('slip-checking')).toBeTruthy();
    expect(view.getByText('ส่งรูปสลิปแล้ว')).toBeTruthy();
    expect(view.getByText('กำลังตรวจสลิป…')).toBeTruthy();
    expect(view.getByText('ตรวจกับธนาคาร — รอสักครู่ อย่าออกจากหน้านี้')).toBeTruthy();
  });

  it('AC 5: a split part shows its own amount and what the table still waits for', async () => {
    const part1 = makePart({ partNo: 1, partCount: 2, amount: '620.00' });
    const part2 = makePart({ id: PART_2, partNo: 2, partCount: 2, amount: '620.00' });
    getVisitMock.mockResolvedValue(makeVisit([part1, part2]));
    verifySlipMock.mockResolvedValueOnce({ ...part1, status: 'completed', confirmedVia: 'slip_verify' });
    const { view } = await renderScanner();
    await view.findByText('฿620.00');
    await scan(view, 'SPLIT-QR');

    expect(await view.findByText('ยืนยันสลิปแล้ว · ฿620.00')).toBeTruthy();
    expect(view.getByText('ส่วนที่ 1/2 ชำระแล้ว · T3 ยังรอโอน ฿620.00')).toBeTruthy();
  });

  it.each([
    ['SLIP_ALREADY_USED', 'สลิปนี้ใช้แล้ว'],
    ['SLIP_WRONG_RECEIVER', 'โอนเข้าบัญชีอื่น'],
    ['SLIP_AMOUNT_SHORT', 'ยอดในสลิปน้อยกว่าบิล'],
  ])('AC 6: money row %s → "%s", "แจ้งแคชเชียร์ที่ POS", only กลับไปที่โต๊ะ', async (code, title) => {
    verifySlipMock.mockRejectedValueOnce(new ApiError(409, code, 'server text'));
    const { view } = await renderScanner();
    await scan(view, 'MONEY-QR');

    expect(await view.findByText(title)).toBeTruthy();
    expect(view.getByText('แจ้งแคชเชียร์ที่ POS')).toBeTruthy();
    expect(view.getByText('กลับไปที่โต๊ะ')).toBeTruthy();
    for (const other of ['สแกนใหม่', 'ลองอีกครั้ง', 'ถ่ายรูปแทน', 'ลองใหม่']) expect(view.queryByText(other)).toBeNull();
    expect(view.queryByTestId('slip-camera-view')).toBeNull();
  });

  it.each([
    ['SLIP_RECEIVER_UNCLEAR', 'ตรวจบัญชีรับไม่ชัด — ยืนยันที่ POS'],
    ['SLIP_SERVICE_UNAVAILABLE', 'ตรวจสลิปไม่ได้ชั่วคราว — ยืนยันที่ POS'],
  ])('AC 6: POS row %s → "%s", only กลับไปที่โต๊ะ', async (code, title) => {
    verifySlipMock.mockRejectedValueOnce(new ApiError(422, code, 'server text'));
    const { view } = await renderScanner();
    await scan(view, 'POS-QR');

    expect(await view.findByText(title)).toBeTruthy();
    expect(view.getByText('กลับไปที่โต๊ะ')).toBeTruthy();
    for (const other of ['สแกนใหม่', 'ลองอีกครั้ง', 'ถ่ายรูปแทน', 'ลองใหม่']) expect(view.queryByText(other)).toBeNull();
  });

  it.each([
    ['INVALID_STATE_TRANSITION', 409],
    ['NOT_FOUND', 404],
  ])('AC 6: %s → the gone row and a tables refetch', async (code, status) => {
    verifySlipMock.mockRejectedValueOnce(new ApiError(status, code, 'server text'));
    getVisitMock.mockResolvedValue(makeVisit([makePart({ status: 'completed', confirmedVia: 'manual' })]));
    const { view, invalidate } = await renderScanner();
    await scan(view, 'GONE-QR');

    expect(await view.findByText('รายการนี้ชำระแล้วหรือถูกยกเลิก — ดูที่ POS')).toBeTruthy();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: TABLES_KEY });
  });

  it('AC 6: no console call carries the slip payload, on a rejection or on success', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      jest.spyOn(console, level).mockImplementation(() => undefined),
    );
    verifySlipMock.mockRejectedValueOnce(new ApiError(422, 'SLIP_INVALID', 'invalid'));
    verifySlipMock.mockResolvedValueOnce(makePart({ status: 'completed', confirmedVia: 'slip_verify' }));
    const { view } = await renderScanner();
    await scan(view, 'SECRET-SLIP-PAYLOAD');
    fireEvent.press(await view.findByText('สแกนใหม่'));
    await scan(view, 'SECRET-SLIP-PAYLOAD');
    await view.findByText('ยืนยันสลิปแล้ว · ฿1,240.00');

    const logged = spies.flatMap((spy) => spy.mock.calls).map((args) => JSON.stringify(args));
    expect(logged.filter((line) => line.includes('SECRET-SLIP-PAYLOAD'))).toEqual([]);
  });

  it('AC 7: the photo path resends the same { image } on ลองอีกครั้ง', async () => {
    verifySlipMock.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'timeout'));
    verifySlipMock.mockResolvedValueOnce(makePart({ status: 'completed', confirmedVia: 'slip_verify' }));
    const { view } = await renderScanner();
    await shoot(view);

    fireEvent.press(await view.findByText('ลองอีกครั้ง'));

    expect(await view.findByText('ยืนยันสลิปแล้ว · ฿1,240.00')).toBeTruthy();
    expect(verifySlipMock).toHaveBeenCalledTimes(2);
    expect(verifySlipMock).toHaveBeenNthCalledWith(1, PAYMENT_ID, { image: '/9j/PHOTO' });
    expect(verifySlipMock).toHaveBeenNthCalledWith(2, PAYMENT_ID, { image: '/9j/PHOTO' });
    expect(mockTakePictureAsync).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['capture rejects', () => mockTakePictureAsync.mockRejectedValueOnce(new Error('camera'))],
    ['resize rejects', () => mockRenderAsync.mockRejectedValueOnce(new Error('resize'))],
    ['a temp file delete fails', () => mockDelete.mockImplementationOnce(() => { throw new Error('delete'); })],
  ])('AC 9: %s → capture-failure row + ลองใหม่, no verifySlip call', async (_case, arrange) => {
    arrange();
    const { view } = await renderScanner();
    await shoot(view);

    expect(await view.findByText(CAPTURE_FAILED)).toBeTruthy();
    expect(view.getByText('ลองใหม่')).toBeTruthy();
    expect(verifySlipMock).not.toHaveBeenCalled();
  });

  it('AC 9: สแกน QR แทน returns from photo mode to QR mode', async () => {
    const { view } = await renderScanner();
    await view.findByTestId('slip-camera-view');
    fireEvent.press(view.getByText('ถ่ายรูปแทน'));
    await view.findByText('ถ่ายให้เห็นสลิปทั้งใบ');

    fireEvent.press(view.getByText('สแกน QR แทน'));

    expect(await view.findByText('ส่องกล้องที่ QR บนสลิป')).toBeTruthy();
    expect(view.queryByText('ถ่ายให้เห็นสลิปทั้งใบ')).toBeNull();
    expect(view.queryByLabelText('ถ่ายรูปสลิป')).toBeNull();
    expect(capturedOnBarcodeScanned).toBeDefined();
  });
});
