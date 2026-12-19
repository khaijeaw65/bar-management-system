import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as meApi from '../../lib/api/me';
import * as menuApi from '../../lib/api/menu';
import * as ordersApi from '../../lib/api/orders';
import { ApiError } from '../../lib/api/client';
import { clearTokens, saveTokens } from '../../lib/auth/token-storage';
import { connectStaffSocket, disconnectStaffSocket } from '../../lib/realtime/socket';
import { mockMenuCategories, mockMenuItems } from '../../mocks/menu';
import { addItem, fillT3Cart, itemId, newQueryClient, openCart, orderTree, renderOrderScreen } from '../../../test/order-entry';
import { advance, fire, fireSoldOut, menuWith, soldOut } from '../../../test/menu-live';
import type { FakeSocket } from '../../../test/fakeSocket';

const mockSockets: FakeSocket[] = [];
jest.mock('socket.io-client', () => ({
  io: jest.fn((url: string, opts: { auth: Record<string, unknown> }) => {
    const { FakeSocket: Fake } = jest.requireActual<typeof import('../../../test/fakeSocket')>('../../../test/fakeSocket');
    const s = new Fake(url, opts);
    mockSockets.push(s);
    return s;
  }),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }),
  useLocalSearchParams: () => ({ visitId: 'aa000000-0000-4000-8000-000000000003', seat: 'T3' }),
}));

// The harness renders no SafeAreaProvider, which a real Toast needs (same mock as order-send.test.tsx).
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: jest.fn(), hide: jest.fn() }, isToastVisible: false }),
}));

const VOID_SOLD_OUT = 'หมดแล้ว — ลบออกเพื่อส่งต่อ';
const row = (name: string) => within(screen.getByTestId(`menu-row-${itemId(name)}`));

describe('menu screen stays live (BRIEF-095 AC 1, AC 3, AC 4)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;
  let itemsSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.useFakeTimers();
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    mockSockets.length = 0;
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    itemsSpy = jest.spyOn(menuApi, 'getMenuItems').mockResolvedValue(mockMenuItems);
    jest.spyOn(menuApi, 'getMenuCategories').mockResolvedValue(mockMenuCategories);
    jest.spyOn(meApi, 'getMyPermissions').mockResolvedValue({ permissions: ['orders:create'], groups: [] });
    await connectStaffSocket();
    await fire(mockSockets, 'connect');
  });

  afterEach(async () => {
    cleanup();
    disconnectStaffSocket();
    await clearTokens();
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('AC 1: sold out while open → one refetch, row muted, cart line void, send off until removed', async () => {
    await renderOrderScreen();
    await fillT3Cart();
    const before = itemsSpy.mock.calls.length;
    itemsSpy.mockResolvedValue(menuWith({ ช้างดราฟต์: soldOut }));

    await fireSoldOut(mockSockets, 'ช้างดราฟต์');

    await waitFor(() => expect(row('ช้างดราฟต์').getByText('หมด')).toBeTruthy());
    expect(itemsSpy.mock.calls.length).toBe(before + 1);
    const cart = await openCart();
    expect(cart.getByText(VOID_SOLD_OUT)).toBeTruthy();
    expect(screen.getByTestId('cart-send')).toBeDisabled();
    await fireEvent.press(cart.getByLabelText('ลบ ช้างดราฟต์'));
    expect(screen.getByTestId('cart-send')).toBeEnabled();
  });

  it('AC 1: a line already sold out when the menu is opened again is void on load', async () => {
    const client = newQueryClient();
    const { view } = await renderOrderScreen(client);
    await addItem('ช้างดราฟต์');
    await view.rerender(orderTree(client, false));
    await advance(10);

    itemsSpy.mockResolvedValue(menuWith({ ช้างดราฟต์: soldOut }));
    await view.rerender(orderTree(client, true));

    await waitFor(() => expect(row('ช้างดราฟต์').getByText('หมด')).toBeTruthy());
    const cart = await openCart();
    expect(cart.getByText(VOID_SOLD_OUT)).toBeTruthy();
    expect(screen.getByTestId('cart-send')).toBeDisabled();
  });

  it('AC 1: a locked cart (network failure) is not voided', async () => {
    jest.spyOn(ordersApi, 'placeOrder').mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'timeout'));
    await renderOrderScreen();
    await addItem('ช้างดราฟต์');
    const cart = await openCart();
    await fireEvent.press(screen.getByTestId('cart-send'));
    expect(await screen.findByText('ส่งออเดอร์ไม่สำเร็จ ลองอีกครั้ง')).toBeTruthy();

    itemsSpy.mockResolvedValue(menuWith({ ช้างดราฟต์: soldOut }));
    await fireSoldOut(mockSockets, 'ช้างดราฟต์');

    await waitFor(() => expect(row('ช้างดราฟต์').getByText('หมด')).toBeTruthy());
    expect(cart.queryByText(VOID_SOLD_OUT)).toBeNull();
    expect(screen.getByTestId('cart-send')).toBeEnabled();
  });

  it('AC 1: a line added from an item sheet opened before the sell-out is void', async () => {
    await renderOrderScreen();
    await fireEvent.press(screen.getByTestId(`menu-row-${itemId('ช้างดราฟต์')}`));
    expect(await screen.findByTestId('item-sheet')).toBeTruthy();
    itemsSpy.mockResolvedValue(menuWith({ ช้างดราฟต์: soldOut }));
    await fireSoldOut(mockSockets, 'ช้างดราฟต์');
    await waitFor(() => expect(row('ช้างดราฟต์').getByText('หมด')).toBeTruthy());

    await fireEvent.press(screen.getByTestId('item-add'));

    const cart = await openCart();
    expect(cart.getByText(VOID_SOLD_OUT)).toBeTruthy();
    expect(screen.getByTestId('cart-send')).toBeDisabled();
  });

  it('AC 3: promo rows show the time window; a sold-out promo and a non-promo keep their chips', async () => {
    const windows = [{ daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startTime: '21:00', endTime: '22:00' }];
    itemsSpy.mockResolvedValue(
      menuWith({
        'Jameson ไฮบอล': { isPromo: true, windows },
        'มาร์การิต้า โปร': { windows },
        เนโกรนี: { isPromo: true, windows },
        โอลด์แฟชั่น: { availableNow: false, unavailableReason: 'out_of_window', windows },
      }),
    );
    await renderOrderScreen();

    expect(row('Jameson ไฮบอล').getByText('โปร · ถึง 22:00')).toBeTruthy();
    expect(row('มาร์การิต้า โปร').getByText('โปร · เริ่ม 21:00')).toBeTruthy();
    expect(row('มาร์การิต้า โปร').queryByText('ยังไม่เปิดขาย')).toBeNull();
    expect(row('เนโกรนี').getByText('หมด')).toBeTruthy();
    expect(row('เนโกรนี').queryByText(/^โปร · /)).toBeNull();
    expect(row('โอลด์แฟชั่น').getByText('ยังไม่เปิดขาย')).toBeTruthy();
    expect(row('โอลด์แฟชั่น').queryByText(/^โปร · /)).toBeNull();
  });

  it('AC 4: socket down > 3 s → notice with rows usable; reconnect refetches; a failed refetch keeps the menu', async () => {
    await renderOrderScreen();
    await addItem('ช้างดราฟต์');

    await fire(mockSockets, 'disconnect', 'transport close');
    await advance(2000);
    expect(screen.queryByTestId('menu-disconnected')).toBeNull();
    await advance(1000);
    const notice = within(screen.getByTestId('menu-disconnected'));
    expect(notice.getByText('การเชื่อมต่อขาด')).toBeTruthy();
    expect(notice.getByText('สถานะเมนูอาจไม่ล่าสุด — ยังสั่งได้ ระบบตรวจของหมด / โปรหมดเวลาอีกครั้งตอนส่ง')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`menu-row-${itemId('โอลด์แฟชั่น')}`));
    expect(await screen.findByTestId('item-sheet')).toBeTruthy();

    const before = itemsSpy.mock.calls.length;
    await fire(mockSockets, 'connect');
    await waitFor(() => expect(screen.queryByTestId('menu-disconnected')).toBeNull());
    expect(itemsSpy.mock.calls.length).toBe(before + 1);

    itemsSpy.mockRejectedValue(new Error('network'));
    await advance(60_000);

    expect(itemsSpy.mock.calls.length).toBe(before + 2);
    expect(screen.queryByText('โหลดเมนูไม่สำเร็จ')).toBeNull();
    expect(screen.getByTestId(`menu-row-${itemId('ช้างดราฟต์')}`)).toBeTruthy();
    expect(screen.getByText('ดูตะกร้า')).toBeTruthy();
  });
});
