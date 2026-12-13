import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { setMockMenuDelayMs, setMockMenuError } from '../../mocks/menu';
import { fillT3Cart, itemId, newQueryClient, openCart, orderTree, renderOrderScreen } from '../../../test/order-entry';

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

describe('leave keeps the cart; discard asks first (BRIEF-075 AC-7)', () => {
  beforeEach(() => {
    Object.values(mockRouter).forEach((fn) => fn.mockClear());
    setMockMenuError(false);
    setMockMenuDelayMs(0);
  });

  afterEach(cleanup);

  it('header back goes to the queue with no dialog; reopening T3 shows the same lines', async () => {
    const client = newQueryClient();
    const { view } = await renderOrderScreen(client);
    await fillT3Cart();

    await fireEvent.press(screen.getByLabelText('กลับ'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('ยกเลิกตะกร้า?')).toBeNull();

    await view.rerender(orderTree(client, false));
    expect(screen.queryByTestId('cart-bar')).toBeNull();
    await view.rerender(orderTree(client, true));
    await screen.findByTestId(`menu-row-${itemId('ช้างดราฟต์')}`);
    const cart = await openCart();
    expect(cart.getAllByTestId(/^cart-line-/)).toHaveLength(2);
  });

  it('"ทิ้งตะกร้า" asks; "อยู่ต่อ" keeps the cart; confirming empties it and goes to the queue', async () => {
    await renderOrderScreen();
    await fillT3Cart();
    const cart = await openCart();

    await fireEvent.press(screen.getByTestId('cart-discard'));
    expect(await screen.findByText('ยกเลิกตะกร้า?')).toBeTruthy();
    expect(screen.getByText('รายการในตะกร้าจะไม่ถูกส่ง')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('discard-cancel'));
    await waitFor(() => expect(screen.queryByText('ยกเลิกตะกร้า?')).toBeNull());
    expect(cart.getAllByTestId(/^cart-line-/)).toHaveLength(2);
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('cart-discard'));
    await fireEvent.press(await screen.findByTestId('discard-confirm'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/orders');
    expect(screen.queryByTestId('cart-bar')).toBeNull();
  });
});
