import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { MyPermissions, PermissionCode } from '@bar/contracts';
import TablesScreen from '../../app/(tabs)/tables';
import { getMyPermissions } from '../../lib/api/me';
import { getFreshMockTables, resetMockTables } from '../../mocks/tables';
import { resetMockTickets } from '../../mocks/tickets';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), setParams: jest.fn() }),
  useLocalSearchParams: () => ({}),
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

jest.mock('../../lib/api/me', () => ({ getMyPermissions: jest.fn() }));
const permissionsMock = jest.mocked(getMyPermissions);

function permissions(codes: PermissionCode[]): MyPermissions {
  return { permissions: codes, groups: [] };
}

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  return render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <TablesScreen />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

async function openT3Sheet() {
  await renderScreen();
  await waitFor(() => expect(screen.getByTestId('seat-tile-T3')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('seat-tile-T3'));
  const sheet = await waitFor(() => screen.getByTestId('table-summary'));
  await waitFor(() => expect(permissionsMock).toHaveBeenCalled());
  await waitFor(() => expect(within(sheet).queryByTestId('summary-loading')).toBeNull());
  return sheet;
}

describe('Table summary sheet — สั่งออเดอร์ (BRIEF-076 AC 5)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '1';
    resetMockTables();
    resetMockTickets();
    mockPush.mockClear();
    permissionsMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
  });

  it('with orders:create the button opens the T3 menu directly', async () => {
    permissionsMock.mockResolvedValue(permissions(['orders:read', 'orders:create', 'tables:read']));
    const sheet = await openT3Sheet();
    const visitId = getFreshMockTables().items.find((entry) => entry.label === 'T3')?.currentVisit?.id;
    if (!visitId) throw new Error('fixture T3 missing');

    await fireEvent.press(await within(sheet).findByText('สั่งออเดอร์'));

    expect(mockPush).toHaveBeenCalledWith(`/order/${visitId}?seat=T3`);
  });

  it('without orders:create the button is absent', async () => {
    permissionsMock.mockResolvedValue(permissions(['orders:read', 'tables:read']));
    const sheet = await openT3Sheet();

    expect(within(sheet).queryByText('สั่งออเดอร์')).toBeNull();
  });
});
