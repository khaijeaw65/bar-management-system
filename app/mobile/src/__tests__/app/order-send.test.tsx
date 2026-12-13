import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { PlaceOrderRequestSchema, type PlaceOrderRequest } from '@bar/contracts';
import * as ordersApi from '../../lib/api/orders';
import * as meApi from '../../lib/api/me';
import { ApiError } from '../../lib/api/client';
import { consumeQueueFilterRequest } from '../../lib/realtime/queue-filter-request';
import { QUEUE_KEY } from '../../hooks/useTicketQueue';
import { VISIT_TICKETS_PREFIX } from '../../hooks/useTables';
import { setMockMenuDelayMs, setMockMenuError } from '../../mocks/menu';
import { resetMockPermissions, setMockPermissions } from '../../mocks/permissions';
import {
  addItem,
  fillT3Cart,
  newQueryClient,
  openCart,
  placedOrder,
  renderOrderScreen,
  T3_VISIT,
  UUID_RE,
  variantId,
} from '../../../test/order-entry';

const mockRouter = { push: jest.fn(), back: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ visitId: 'aa000000-0000-4000-8000-000000000003', seat: 'T3' }),
}));

const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

type PlaceCall = [string, PlaceOrderRequest, string];

let placeSpy: jest.SpyInstance;
const calls = () => placeSpy.mock.calls as PlaceCall[];
const call = (index: number): PlaceCall => {
  const found = calls()[index];
  if (!found) throw new Error(`placeOrder call ${index} missing`);
  return found;
};

async function pressSend() {
  await fireEvent.press(screen.getByTestId('cart-send'));
}

describe('send the order (BRIEF-075 AC-1, AC-3, AC-4, AC-5, AC-10)', () => {
  beforeEach(() => {
    mockShow.mockClear();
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

  it('AC-1: one POST with a valid body and a UUID key; 201 → orders tab on ใหม่, Toast, cart empty, queue refetched', async () => {
    placeSpy.mockResolvedValue(placedOrder());
    const client = newQueryClient();
    const invalidate = jest.spyOn(client, 'invalidateQueries');
    await renderOrderScreen(client);
    await fillT3Cart();
    await openCart();
    await pressSend();

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/orders'));
    expect(placeSpy).toHaveBeenCalledTimes(1);
    const [visitId, body, key] = call(0);
    expect(visitId).toBe(T3_VISIT);
    expect(PlaceOrderRequestSchema.safeParse(body).success).toBe(true);
    expect(body.items).toHaveLength(2);
    expect(key).toMatch(UUID_RE);
    expect(consumeQueueFilterRequest()).toBe('pending');
    expect(mockShow).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'ส่งออเดอร์ T3 แล้ว · 3 รายการ', description: '#0045 · ฿520.00' }),
    );
    expect(screen.queryByTestId('cart-bar')).toBeNull();
    expect(invalidate).toHaveBeenCalledWith(expect.objectContaining({ queryKey: QUEUE_KEY }));
    expect(invalidate).toHaveBeenCalledWith(expect.objectContaining({ queryKey: VISIT_TICKETS_PREFIX }));
  });

  it('AC-3: timeout → cart·6, edits locked; "ลองส่งอีกครั้ง" reuses the same key', async () => {
    placeSpy
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'timeout of 15000ms exceeded'))
      .mockResolvedValueOnce(placedOrder());
    await renderOrderScreen();
    await fillT3Cart();
    const cart = await openCart();
    await pressSend();

    expect(await screen.findByText('ส่งออเดอร์ไม่สำเร็จ ลองอีกครั้ง')).toBeTruthy();
    expect(screen.getByText('ตะกร้ายังอยู่ครบ — ส่งซ้ำจะไม่เกิดออเดอร์ซ้ำ')).toBeTruthy();
    const total = cart.getByTestId('cart-total').props.children as string;
    const beerLine = cart.getAllByTestId(/^cart-line-/)[1];
    if (!beerLine) throw new Error('beer line missing');
    await fireEvent.press(within(beerLine).getByLabelText('เพิ่มจำนวน'));
    await fireEvent.press(within(beerLine).getByLabelText('ลบ ช้างดราฟต์'));
    expect(cart.getByTestId('cart-total').props.children).toBe(total);

    await fireEvent.press(screen.getByText('ลองส่งอีกครั้ง'));
    await waitFor(() => expect(placeSpy).toHaveBeenCalledTimes(2));
    expect(call(1)[2]).toBe(call(0)[2]);
  });

  it('AC-4: sold_out + out_of_stock → two void lines, cart·5, send blocked until removed; next send has a new key', async () => {
    placeSpy
      .mockRejectedValueOnce(
        new ApiError(409, 'ITEM_UNAVAILABLE', 'รายการนี้หมดหรือยังไม่เปิดขาย', {
          details: [
            { variantId: variantId('ช้างดราฟต์'), reason: 'sold_out' },
            { variantId: variantId('โอลด์แฟชั่น'), reason: 'out_of_stock' },
          ],
        }),
      )
      .mockResolvedValueOnce(placedOrder());
    await renderOrderScreen();
    await fillT3Cart();
    await addItem('Jameson ไฮบอล');
    const cart = await openCart();
    await pressSend();

    expect(await screen.findByText('มีรายการที่หมดแล้ว 2 รายการ')).toBeTruthy();
    expect(screen.getByText('ลบออกก่อนจึงจะส่งได้')).toBeTruthy();
    expect(cart.getAllByText('หมดแล้ว — ลบออกเพื่อส่งต่อ')).toHaveLength(2);
    expect(screen.getByTestId('cart-send')).toBeDisabled();
    await pressSend();
    expect(placeSpy).toHaveBeenCalledTimes(1);

    await fireEvent.press(cart.getByLabelText('ลบ ช้างดราฟต์'));
    expect(screen.getByTestId('cart-send')).toBeDisabled();
    await fireEvent.press(cart.getByLabelText('ลบ โอลด์แฟชั่น'));
    expect(screen.getByTestId('cart-send')).toBeEnabled();

    await pressSend();
    await waitFor(() => expect(placeSpy).toHaveBeenCalledTimes(2));
    expect(call(1)[1].items).toHaveLength(1);
    expect(call(1)[2]).toMatch(UUID_RE);
    expect(call(1)[2]).not.toBe(call(0)[2]);
  });

  it('AC-4: out_of_window only → promo void line and the cart·9 body', async () => {
    placeSpy.mockRejectedValueOnce(
      new ApiError(409, 'ITEM_UNAVAILABLE', 'รายการนี้หมดหรือยังไม่เปิดขาย', {
        details: [{ variantId: variantId('ช้างดราฟต์'), reason: 'out_of_window' }],
      }),
    );
    await renderOrderScreen();
    await fillT3Cart();
    const cart = await openCart();
    await pressSend();

    expect(await screen.findByText('โปรหมดเวลาแล้ว 1 รายการ')).toBeTruthy();
    expect(screen.getByText('โปรนี้หมดเวลาแล้ว — ลบออก หรือสั่งเมนูปกติแทน')).toBeTruthy();
    expect(cart.getByText('หมดเวลาโปร — ลบออกเพื่อส่งต่อ')).toBeTruthy();
    expect(screen.getByTestId('cart-send')).toBeDisabled();
  });

  it('AC-5: INVALID_STATE_TRANSITION → cart·7; "กลับไปคิวออเดอร์" clears the cart and goes to the orders tab', async () => {
    placeSpy.mockRejectedValueOnce(new ApiError(409, 'INVALID_STATE_TRANSITION', 'สถานะโต๊ะไม่ถูกต้อง'));
    await renderOrderScreen();
    await fillT3Cart();
    await openCart();
    await pressSend();

    expect(await screen.findByText('โต๊ะนี้ถูกปิดแล้ว')).toBeTruthy();
    expect(screen.getByText('ออเดอร์ไม่ถูกส่ง เลือกโต๊ะใหม่จากคิวออเดอร์')).toBeTruthy();
    expect(screen.getByTestId('cart-send')).toBeDisabled();

    await fireEvent.press(screen.getByText('กลับไปคิวออเดอร์'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/orders');
    expect(screen.queryByTestId('cart-bar')).toBeNull();
  });

  it('AC-5: 403 → cart·11, cart kept, permissions refetched once, send disabled', async () => {
    setMockPermissions(['orders:read', 'orders:update_status', 'venue:read', 'tables:read']);
    const permSpy = jest.spyOn(meApi, 'getMyPermissions');
    placeSpy.mockRejectedValueOnce(new ApiError(403, 'FORBIDDEN', 'ไม่มีสิทธิ์'));
    await renderOrderScreen();
    await fillT3Cart();
    const cart = await openCart();
    await waitFor(() => expect(permSpy).toHaveBeenCalled());
    const before = permSpy.mock.calls.length;
    await pressSend();

    expect(await screen.findByText('บัญชีนี้ไม่มีสิทธิ์ส่งออเดอร์แล้ว')).toBeTruthy();
    expect(screen.getByText('ตะกร้ายังอยู่ — ให้ผู้จัดการตรวจสิทธิ์ หรือให้พนักงานอื่นส่งแทน')).toBeTruthy();
    expect(cart.getAllByTestId(/^cart-line-/)).toHaveLength(2);
    await waitFor(() => expect(permSpy.mock.calls.length).toBe(before + 1));
    expect(screen.getByTestId('cart-send')).toBeDisabled();
  });

  it('AC-10: other 4xx → Alert with the server message, no retry; cart stays editable', async () => {
    placeSpy.mockRejectedValueOnce(new ApiError(400, 'VALIDATION_ERROR', 'ไม่พบรายการ'));
    await renderOrderScreen();
    await fillT3Cart();
    const cart = await openCart();
    await pressSend();

    expect(await screen.findByText('ไม่พบรายการ')).toBeTruthy();
    expect(screen.queryByText('ลองส่งอีกครั้ง')).toBeNull();
    const beerLine = cart.getAllByTestId(/^cart-line-/)[1];
    if (!beerLine) throw new Error('beer line missing');
    await fireEvent.press(within(beerLine).getByLabelText('เพิ่มจำนวน'));
    expect(cart.getByTestId('cart-total').props.children).toBe('฿640.00');
    expect(screen.getByTestId('cart-send')).toBeEnabled();
  });
});
