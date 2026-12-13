import React, { type ReactNode } from 'react';
import { act, cleanup, fireEvent, renderHook, screen, within } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Order } from '@bar/contracts';
import * as ordersApi from '../../lib/api/orders';
import { CartProvider, useVisitCart } from '../../lib/order/cart-store';
import type { NewCartLine } from '../../lib/order/cart';
import { usePlaceOrder } from '../../hooks/usePlaceOrder';
import { setMockMenuDelayMs, setMockMenuError } from '../../mocks/menu';
import { fillT3Cart, newQueryClient, openCart, renderOrderScreen, T3_VISIT } from '../../../test/order-entry';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() }),
  useLocalSearchParams: () => ({ visitId: 'aa000000-0000-4000-8000-000000000003', seat: 'T3' }),
}));

const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

const BEER: NewCartLine = {
  itemId: 'f1000001-0000-4000-8000-000000000001',
  itemName: 'ช้างดราฟต์',
  itemType: 'simple',
  variantId: 'f4000001-0000-4000-8000-000000000001',
  variantName: 'แก้ว',
  modifierOptionIds: [],
  modifierNames: [],
  orderedByName: null,
  notes: null,
  quantity: 2,
  unitPrice: '120.00',
};

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={newQueryClient()}>
      <CartProvider>{children}</CartProvider>
    </QueryClientProvider>
  );
}

describe('usePlaceOrder (BRIEF-075 AC-2)', () => {
  beforeEach(() => {
    setMockMenuError(false);
    setMockMenuDelayMs(0);
  });

  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  it('three sends in one tick make one request; edits are ignored while it is pending', async () => {
    const spy = jest.spyOn(ordersApi, 'placeOrder').mockReturnValue(new Promise<Order>(() => undefined));
    const { result } = await renderHook(
      () => ({ cart: useVisitCart(T3_VISIT), order: usePlaceOrder(T3_VISIT) }),
      { wrapper },
    );
    await act(async () => result.current.cart.add(BEER));
    await act(async () => {
      result.current.order.send();
      result.current.order.send();
      result.current.order.send();
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(result.current.order.isPending).toBe(true);

    const id = result.current.cart.lines[0]?.id;
    if (!id) throw new Error('line missing');
    await act(async () => result.current.cart.setQuantity(id, 5));
    expect(result.current.cart.lines[0]?.quantity).toBe(2);
  });

  it('the send button reads "กำลังส่ง…" and the stepper does nothing while pending', async () => {
    const spy = jest.spyOn(ordersApi, 'placeOrder').mockReturnValue(new Promise<Order>(() => undefined));
    await renderOrderScreen();
    await fillT3Cart();
    const cart = await openCart();
    await fireEvent.press(screen.getByTestId('cart-send'));
    await fireEvent.press(screen.getByTestId('cart-send'));
    await fireEvent.press(screen.getByTestId('cart-send'));

    expect(spy).toHaveBeenCalledTimes(1);
    expect(within(screen.getByTestId('cart-send')).getByText('กำลังส่ง…')).toBeTruthy();
    const total = cart.getByTestId('cart-total').props.children as string;
    const beerLine = cart.getAllByTestId(/^cart-line-/)[1];
    if (!beerLine) throw new Error('beer line missing');
    await fireEvent.press(within(beerLine).getByLabelText('เพิ่มจำนวน'));
    expect(cart.getByTestId('cart-total').props.children).toBe(total);
  });
});
