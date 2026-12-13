import React from 'react';
import { render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { MyPermissions, Order, Ticket, TicketList, VenueSettings } from '@bar/contracts';
import { apiClient } from '../src/lib/api/client';
import { getFreshMockTickets } from '../src/mocks/tickets';
import { getMockVenue } from '../src/mocks/venue';
import { getMockPermissions } from '../src/mocks/permissions';

/** BRIEF-060 acceptance harness: one stubbed transport for queue, order, venue, permissions and the issue calls. */

export const staffBeam = { staffId: '00000000-0000-4000-8000-000000000001', displayName: 'บีม' };

/** Local wall-clock time → ISO, so "20:41" reads the same in every test time zone. */
export const at = (h: number, m: number): string => new Date(2026, 11, 11, h, m).toISOString();

export function fixture(orderNumber: number): Ticket {
  const t = getFreshMockTickets().items.find((x) => x.orderNumber === orderNumber);
  if (!t) throw new Error(`fixture #${orderNumber} missing`);
  return t;
}

export function orderOf(...tickets: Ticket[]): Order {
  const [first] = tickets;
  if (!first) throw new Error('orderOf needs a ticket');
  return {
    id: first.orderId,
    visitId: 'd0000001-0000-4000-8000-000000000001',
    orderNumber: first.orderNumber,
    businessDate: '2026-12-11',
    createdAt: first.createdAt,
    createdBy: null,
    tickets,
    total: '0.00',
  };
}

export interface Transport {
  queue: TicketList;
  orders: Map<string, Order>;
  venue: VenueSettings;
  perms: MyPermissions;
  /** Next answer for GET /orders/:id — a function may throw. */
  onGetOrder?: (id: string) => Order;
  onPost: (url: string, body: unknown) => Promise<unknown>;
}

export const transport: Transport = {
  queue: { items: [] },
  orders: new Map(),
  venue: getMockVenue(),
  perms: getMockPermissions(),
  onPost: async (url) => {
    throw new Error(`unexpected POST ${url}`);
  },
};

export let getSpy: jest.SpyInstance;
export let postSpy: jest.SpyInstance;

export function resetTransport(): void {
  transport.queue = { items: [] };
  transport.orders = new Map();
  transport.venue = { ...getMockVenue(), kitchenDisplayEnabled: false };
  transport.perms = getMockPermissions();
  transport.onGetOrder = undefined;
  transport.onPost = async (url) => {
    throw new Error(`unexpected POST ${url}`);
  };
  getSpy = jest.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
    if (url === '/tickets') return transport.queue;
    if (url === '/venue') return transport.venue;
    if (url === '/me/permissions') return transport.perms;
    if (url.startsWith('/orders/')) {
      const id = url.slice('/orders/'.length);
      if (transport.onGetOrder) return transport.onGetOrder(id);
      const order = transport.orders.get(id);
      if (!order) throw new Error(`no order ${id}`);
      return order;
    }
    throw new Error(`unexpected GET ${url}`);
  });
  postSpy = jest
    .spyOn(apiClient, 'post')
    .mockImplementation(async (url: string, body?: unknown) => transport.onPost(url, body));
}

export const getCalls = (url: string): number => getSpy.mock.calls.filter(([u]) => u === url).length;
export const posts = (): { url: string; body: unknown }[] =>
  postSpy.mock.calls.map(([url, body]) => ({ url: String(url), body }));

export function newClient(seedQueue?: TicketList): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  if (seedQueue) client.setQueryData(['tickets', 'queue'], seedQueue);
  return client;
}

export async function renderWith(ui: React.ReactElement, client: QueryClient = newClient()) {
  return await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </HeroUINativeProvider>,
  );
}
