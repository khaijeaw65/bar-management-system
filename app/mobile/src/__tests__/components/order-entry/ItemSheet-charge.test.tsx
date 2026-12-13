import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import type { PlaceOrderRequest } from '@bar/contracts';
import * as ordersApi from '../../../lib/api/orders';
import { setMockMenuDelayMs, setMockMenuError } from '../../../mocks/menu';
import { itemId, openCart, placedOrder, renderOrderScreen } from '../../../../test/order-entry';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() }),
  useLocalSearchParams: () => ({ visitId: 'aa000000-0000-4000-8000-000000000003', seat: 'T3' }),
}));

const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

describe('charge item needs a name (BRIEF-075 AC-6)', () => {
  beforeEach(() => {
    setMockMenuError(false);
    setMockMenuDelayMs(0);
  });

  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  it('add is disabled with the FieldError until a name is picked; the line carries "ค่าบริการ" and sends the name', async () => {
    const spy = jest.spyOn(ordersApi, 'placeOrder').mockResolvedValue(placedOrder());
    await renderOrderScreen();
    await fireEvent.press(screen.getByTestId(`menu-row-${itemId('ค่าเปิดขวด')}`));
    const sheet = within(await screen.findByTestId('item-sheet'));

    expect(sheet.getByText('คิดกับใคร?')).toBeTruthy();
    expect(sheet.queryByText('สั่งโดย')).toBeNull();
    expect(sheet.getByText('ค่าบริการต้องระบุชื่อลูกค้า')).toBeTruthy();
    expect(screen.getByTestId('item-add')).toBeDisabled();

    await fireEvent.press(sheet.getByText('+ ชื่อใหม่'));
    await fireEvent.changeText(sheet.getByPlaceholderText('ชื่อลูกค้า'), 'เอ');
    await fireEvent.press(sheet.getByText('ตกลง'));
    expect(sheet.queryByText('ค่าบริการต้องระบุชื่อลูกค้า')).toBeNull();
    expect(screen.getByTestId('item-add')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('item-add'));

    const cart = await openCart();
    const line = cart.getAllByTestId(/^cart-line-/)[0];
    if (!line) throw new Error('charge line missing');
    expect(within(line).getByText('ค่าบริการ')).toBeTruthy();
    expect(within(line).getByText('สั่งโดย เอ')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('cart-send'));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    const body = spy.mock.calls[0]?.[1] as PlaceOrderRequest;
    expect(body.items[0]?.orderedByName).toBe('เอ');
  });
});
