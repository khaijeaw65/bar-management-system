import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import OrderMenuScreen from '../../../app/order/[visitId]';
import { CartProvider } from '../../../lib/order/cart-store';
import { mockMenuItems, setMockMenuDelayMs, setMockMenuError } from '../../../mocks/menu';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ visitId: 'aa000000-0000-4000-8000-000000000003', seat: 'T3' }),
}));

// Toast renders through a SafeAreaProvider the test tree does not have (same mock as the queue suites).
const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

function itemId(name: string): string {
  const item = mockMenuItems.items.find((entry) => entry.name === name);
  if (!item) throw new Error(`item ${name} missing`);
  return item.id;
}

async function openMenu() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={queryClient}>
        <CartProvider>
          <OrderMenuScreen />
        </CartProvider>
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
  await screen.findByTestId(`menu-row-${itemId('ช้างดราฟต์')}`);
}

describe('item sheet + cart on the menu screen (AC-6, AC-7 UI)', () => {
  beforeEach(() => {
    mockShow.mockClear();
    setMockMenuError(false);
    setMockMenuDelayMs(0);
  });

  afterEach(cleanup);

  it('blocks a missing required group, then adds the priced line to the cart bar', async () => {
    await openMenu();
    await fireEvent.press(screen.getByTestId(`menu-row-${itemId('โอลด์แฟชั่น')}`));
    const sheet = within(await screen.findByTestId('item-sheet'));
    expect(sheet.getByText('เพิ่มลงตะกร้า · ฿280.00')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('item-add'));
    expect(await screen.findByText('กรุณาเลือกระดับน้ำแข็ง')).toBeTruthy();
    expect(screen.queryByTestId('cart-bar')).toBeNull();

    await fireEvent.press(sheet.getByText('ก้อนใหญ่'));
    await fireEvent.press(sheet.getByText('เชอร์รี่'));
    await fireEvent.press(sheet.getByText('เปลือกส้ม'));
    expect(sheet.getByText('เลือกได้สูงสุด 2 — เอาออกก่อนเพื่อเลือกอันอื่น')).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId('item-qty')).getByLabelText('เพิ่มจำนวน'));
    expect(sheet.getByText('เพิ่มลงตะกร้า · ฿620.00')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('item-add'));
    expect(screen.queryByTestId('item-sheet')).toBeNull();
    expect(within(screen.getByTestId('cart-bar')).getByText('ตะกร้า 2 รายการ · ฿620.00')).toBeTruthy();
    expect(within(screen.getByTestId(`menu-row-badge-${itemId('โอลด์แฟชั่น')}`)).getByText('2')).toBeTruthy();
    expect(mockShow).toHaveBeenLastCalledWith(expect.objectContaining({ label: 'เพิ่ม โอลด์แฟชั่น ×2 แล้ว' }));
  });

  it('merges identical adds; cart stepper and ✕ update the total', async () => {
    await openMenu();
    for (let i = 0; i < 2; i += 1) {
      await fireEvent.press(screen.getByTestId(`menu-row-${itemId('ช้างดราฟต์')}`));
      await screen.findByTestId('item-sheet');
      await fireEvent.press(screen.getByTestId('item-add'));
    }
    await fireEvent.press(screen.getByTestId(`menu-row-${itemId('Jameson ไฮบอล')}`));
    await screen.findByTestId('item-sheet');
    await fireEvent.press(screen.getByTestId('item-add'));
    expect(within(screen.getByTestId('cart-bar')).getByText('ตะกร้า 3 รายการ · ฿420.00')).toBeTruthy();

    await fireEvent.press(screen.getByText('ดูตะกร้า'));
    const cart = within(await screen.findByTestId('cart-sheet'));
    expect(cart.getAllByTestId(/^cart-line-/)).toHaveLength(2);
    // newest first
    expect(cart.getAllByText(/ · แก้ว$/).map((node) => node.props.children)).toEqual([
      'Jameson ไฮบอล · แก้ว',
      'ช้างดราฟต์ · แก้ว',
    ]);
    expect(cart.getByTestId('cart-total').props.children).toBe('฿420.00');

    const beerLine = cart.getAllByTestId(/^cart-line-/)[1]!;
    await fireEvent.press(within(beerLine).getByLabelText('เพิ่มจำนวน'));
    expect(cart.getByTestId('cart-total').props.children).toBe('฿540.00');

    await fireEvent.press(within(beerLine).getByLabelText('ลบ ช้างดราฟต์'));
    expect(cart.getAllByTestId(/^cart-line-/)).toHaveLength(1);
    expect(cart.getByTestId('cart-total').props.children).toBe('฿180.00');
  });
});
