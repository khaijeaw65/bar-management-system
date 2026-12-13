import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as ordersApi from '../../../lib/api/orders';
import { ApiError } from '../../../lib/api/client';
import { consumeQueueFilterRequest } from '../../../lib/realtime/queue-filter-request';
import { setMockMenuDelayMs, setMockMenuError } from '../../../mocks/menu';
import { resetMockPermissions } from '../../../mocks/permissions';
import { fillT3Cart, openCart, placedOrder, renderOrderScreen, variantId } from '../../../../test/order-entry';

const mockRouter = { push: jest.fn(), back: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ visitId: 'aa000000-0000-4000-8000-000000000003', seat: 'T3' }),
}));

jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: jest.fn(), hide: jest.fn() }, isToastVisible: false }),
}));

let placeSpy: jest.SpyInstance;

async function pressSend() {
  await fireEvent.press(screen.getByTestId('cart-send'));
}

describe('cart sheet follows the CD-14 board (BRIEF-075 audit round 1 #3, #4)', () => {
  beforeEach(() => {
    Object.values(mockRouter).forEach((fn) => fn.mockClear());
    setMockMenuError(false);
    setMockMenuDelayMs(0);
    resetMockPermissions();
    consumeQueueFilterRequest();
    placeSpy = jest.spyOn(ordersApi, 'placeOrder');
  });

  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  it('cart·6: the footer primary reads "ลองส่งอีกครั้ง" and the alert has no button', async () => {
    placeSpy
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'timeout of 15000ms exceeded'))
      .mockResolvedValueOnce(placedOrder());
    await renderOrderScreen();
    await fillT3Cart();
    await openCart();
    await pressSend();

    const alert = await screen.findByTestId('send-alert');
    expect(within(alert).queryByText('ลองส่งอีกครั้ง')).toBeNull();
    expect(within(screen.getByTestId('cart-send')).getByText('ลองส่งอีกครั้ง')).toBeTruthy();

    await pressSend();
    await waitFor(() => expect(placeSpy).toHaveBeenCalledTimes(2));
  });

  it('cart·7: the footer holds only "กลับไปคิวออเดอร์"; the alert has no button', async () => {
    placeSpy.mockRejectedValueOnce(new ApiError(409, 'INVALID_STATE_TRANSITION', 'สถานะโต๊ะไม่ถูกต้อง'));
    await renderOrderScreen();
    await fillT3Cart();
    await openCart();
    await pressSend();

    const alert = await screen.findByTestId('send-alert');
    expect(within(alert).queryByText('กลับไปคิวออเดอร์')).toBeNull();
    expect(within(screen.getByTestId('cart-back-to-queue')).getByText('กลับไปคิวออเดอร์')).toBeTruthy();
    expect(screen.queryByTestId('cart-send')).toBeNull();
    expect(screen.queryByTestId('cart-discard')).toBeNull();
  });

  it('R2-1: an all-void cart keeps the cart bar, so the void line can still be reached and removed', async () => {
    placeSpy.mockRejectedValueOnce(
      new ApiError(409, 'ITEM_UNAVAILABLE', 'รายการนี้หมดหรือยังไม่เปิดขาย', {
        details: [
          { variantId: variantId('ช้างดราฟต์'), reason: 'sold_out' },
          { variantId: variantId('โอลด์แฟชั่น'), reason: 'sold_out' },
        ],
      }),
    );
    await renderOrderScreen();
    await fillT3Cart();
    const cart = await openCart();
    await pressSend();
    await screen.findByText('มีรายการที่หมดแล้ว 2 รายการ');

    expect(cart.getAllByText('ลบออก')).toHaveLength(2);
    expect(screen.getByTestId('cart-bar')).toBeTruthy();
    expect(screen.getByText('ตะกร้า 0 รายการ · ฿0.00')).toBeTruthy();
    expect(screen.getByText('ดูตะกร้า')).toBeTruthy();
  });

  it('cart·5: a void line has the struck price, "ลบออก" and no stepper; a live line keeps its stepper', async () => {
    placeSpy.mockRejectedValueOnce(
      new ApiError(409, 'ITEM_UNAVAILABLE', 'รายการนี้หมดหรือยังไม่เปิดขาย', {
        details: [{ variantId: variantId('ช้างดราฟต์'), reason: 'sold_out' }],
      }),
    );
    await renderOrderScreen();
    await fillT3Cart();
    const cart = await openCart();
    await pressSend();

    await screen.findByText('มีรายการที่หมดแล้ว 1 รายการ');
    const [first, second] = cart.getAllByTestId(/^cart-line-/);
    if (!first || !second) throw new Error('two cart lines expected');
    const voidLine = within(first).queryByText('ลบออก') ? first : second;
    const liveLine = voidLine === first ? second : first;

    expect(within(voidLine).getByText('ลบออก')).toBeTruthy();
    expect(within(voidLine).getByText('หมด')).toBeTruthy();
    expect(within(voidLine).queryByLabelText('เพิ่มจำนวน')).toBeNull();
    expect(within(liveLine).getByLabelText('เพิ่มจำนวน')).toBeTruthy();

    await fireEvent.press(within(voidLine).getByText('ลบออก'));
    expect(cart.getAllByTestId(/^cart-line-/)).toHaveLength(1);
    expect(screen.getByTestId('cart-send')).toBeEnabled();
  });
});
