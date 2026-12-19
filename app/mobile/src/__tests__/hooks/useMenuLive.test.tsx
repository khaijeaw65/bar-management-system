import { cleanup, screen } from '@testing-library/react-native';
import { QueryClient } from '@tanstack/react-query';
import * as meApi from '../../lib/api/me';
import * as menuApi from '../../lib/api/menu';
import { clearTokens, saveTokens } from '../../lib/auth/token-storage';
import * as socketLib from '../../lib/realtime/socket';
import { mockMenuCategories, mockMenuItems } from '../../mocks/menu';
import { orderTree, renderOrderScreen } from '../../../test/order-entry';
import { advance, fire, MENU_ITEMS_KEY } from '../../../test/menu-live';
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

describe('menu refetch while the menu route is mounted (BRIEF-095 AC 2, AC 4)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;
  let itemsSpy: jest.SpyInstance;
  let categoriesSpy: jest.SpyInstance;
  let client: QueryClient;
  const itemCalls = () => itemsSpy.mock.calls.length;
  const categoryCalls = () => categoriesSpy.mock.calls.length;

  beforeEach(async () => {
    jest.useFakeTimers();
    mockSockets.length = 0;
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    itemsSpy = jest.spyOn(menuApi, 'getMenuItems').mockResolvedValue(mockMenuItems);
    categoriesSpy = jest.spyOn(menuApi, 'getMenuCategories').mockResolvedValue(mockMenuCategories);
    jest.spyOn(meApi, 'getMyPermissions').mockResolvedValue({ permissions: ['orders:create'], groups: [] });
    // Default gcTime: the cache outlives the route, so a late invalidation would be visible.
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  afterEach(async () => {
    cleanup();
    client.clear();
    socketLib.disconnectStaffSocket();
    await clearTokens();
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('AC 2: menu.changed, each reconnect and each 60 s refetch once; nothing after unmount', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    await socketLib.connectStaffSocket();
    await fire(mockSockets, 'connect');
    const { view } = await renderOrderScreen(client);
    const items = itemCalls();
    const categories = categoryCalls();

    await fire(mockSockets, 'menu.changed', {});
    expect(itemCalls()).toBe(items + 1);
    expect(categoryCalls()).toBe(categories + 1);

    await fire(mockSockets, 'disconnect', 'transport close');
    await fire(mockSockets, 'connect');
    expect(itemCalls()).toBe(items + 2);
    expect(categoryCalls()).toBe(categories + 2);

    await advance(60_000);
    expect(itemCalls()).toBe(items + 3);
    expect(categoryCalls()).toBe(categories + 2);

    await view.rerender(orderTree(client, false));
    await fire(mockSockets, 'menu.changed', {});
    await advance(60_000);
    expect(itemCalls()).toBe(items + 3);
    expect(client.getQueryState(MENU_ITEMS_KEY)?.isInvalidated).toBe(false);
  });

  it('AC 4: mock mode → no subscription and no notice; the 60 s refetch still runs', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '1';
    const subscribe = jest.spyOn(socketLib, 'subscribeStaffEvents');
    await renderOrderScreen(client);
    const items = itemCalls();

    await advance(3000);
    expect(screen.queryByTestId('menu-disconnected')).toBeNull();
    expect(subscribe).not.toHaveBeenCalled();

    await advance(60_000);
    expect(itemCalls()).toBe(items + 1);
  });
});
