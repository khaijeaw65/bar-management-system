import React from 'react';
import { render, screen, cleanup } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import { Text } from 'react-native';
import type { MyPermissions } from '@bar/contracts';
import { OrderFabGate } from '../../../components/order-entry/OrderFabGate';
import * as meApi from '../../../lib/api/me';
import { useMyPermissions } from '../../../hooks/useMyPermissions';
import { resetMockPermissions, setMockPermissions } from '../../../mocks/permissions';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

/** Renders once permissions have settled, in the same commit as the gate. */
function Settled() {
  const permissions = useMyPermissions();
  return permissions.isSuccess || permissions.isError ? <Text testID="perms-settled">settled</Text> : null;
}

async function renderGate() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={queryClient}>
        <OrderFabGate />
        <Settled />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

describe('OrderFabGate (BRIEF-075 AC-9)', () => {
  beforeEach(resetMockPermissions);

  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  it('shown with orders:create', async () => {
    setMockPermissions(['orders:read', 'orders:create', 'tables:read']);
    await renderGate();
    expect(await screen.findByTestId('order-fab')).toBeTruthy();
  });

  it('hidden without orders:create', async () => {
    setMockPermissions(['orders:read', 'orders:update_status', 'tables:read']);
    await renderGate();
    await screen.findByTestId('perms-settled');
    expect(screen.queryByTestId('order-fab')).toBeNull();
  });

  it('hidden while permissions load', async () => {
    jest.spyOn(meApi, 'getMyPermissions').mockReturnValue(new Promise<MyPermissions>(() => undefined));
    await renderGate();
    expect(screen.queryByTestId('order-fab')).toBeNull();
  });

  it('hidden when permissions fail', async () => {
    jest.spyOn(meApi, 'getMyPermissions').mockRejectedValue(new Error('offline'));
    await renderGate();
    await screen.findByTestId('perms-settled');
    expect(screen.queryByTestId('order-fab')).toBeNull();
  });
});
