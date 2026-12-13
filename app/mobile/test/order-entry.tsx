import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import { OrderSchema, type Order } from '@bar/contracts';
import OrderMenuScreen from '../src/app/order/[visitId]';
import { CartProvider } from '../src/lib/order/cart-store';
import { mockMenuItems } from '../src/mocks/menu';
import { getFreshMockTickets } from '../src/mocks/tickets';

/** BRIEF-075 acceptance helpers: the menu route for T3 with the real cart store. */
export const T3_VISIT = 'aa000000-0000-4000-8000-000000000003';
export const ME_STAFF_ID = 'c0000000-0000-4000-8000-0000000000e1';
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function itemId(name: string): string {
  const item = mockMenuItems.items.find((entry) => entry.name === name);
  if (!item) throw new Error(`item ${name} missing`);
  return item.id;
}

export function variantId(name: string): string {
  const variant = mockMenuItems.items.find((entry) => entry.name === name)?.variants[0];
  if (!variant) throw new Error(`variant of ${name} missing`);
  return variant.id;
}

export function newQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
}

export function orderTree(client: QueryClient, shown = true) {
  return (
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <CartProvider>{shown ? <OrderMenuScreen /> : null}</CartProvider>
      </QueryClientProvider>
    </HeroUINativeProvider>
  );
}

export async function renderOrderScreen(client: QueryClient = newQueryClient()) {
  const view = await render(orderTree(client));
  await screen.findByTestId(`menu-row-${itemId('ช้างดราฟต์')}`);
  return { view, client };
}

/** Opens the item sheet, picks options and quantity, adds the line. */
export async function addItem(name: string, { options = [], quantity = 1 }: { options?: string[]; quantity?: number } = {}) {
  await fireEvent.press(screen.getByTestId(`menu-row-${itemId(name)}`));
  const sheet = within(await screen.findByTestId('item-sheet'));
  for (const option of options) {
    await fireEvent.press(sheet.getByText(option));
  }
  for (let i = 1; i < quantity; i += 1) {
    await fireEvent.press(within(screen.getByTestId('item-qty')).getByLabelText('เพิ่มจำนวน'));
  }
  await fireEvent.press(screen.getByTestId('item-add'));
}

/** CD-14 J1 cart: 2× ช้างดราฟต์ + 1× โอลด์แฟชั่น (ice required) = ฿520.00, 3 items. */
export async function fillT3Cart() {
  await addItem('ช้างดราฟต์', { quantity: 2 });
  await addItem('โอลด์แฟชั่น', { options: ['ก้อนใหญ่'] });
}

export async function openCart() {
  await fireEvent.press(screen.getByText('ดูตะกร้า'));
  return within(await screen.findByTestId('cart-sheet'));
}

/** 201 body of POST /visits/:id/orders for T3 — schema-checked. */
export function placedOrder(createdBy: Order['createdBy'] = { staffId: ME_STAFF_ID, displayName: 'มิ้นท์' }): Order {
  const base = getFreshMockTickets().items[0];
  if (!base) throw new Error('ticket fixture missing');
  return OrderSchema.parse({
    id: base.orderId,
    visitId: T3_VISIT,
    orderNumber: 45,
    businessDate: '2026-12-13',
    createdAt: base.createdAt,
    createdBy,
    tickets: [{ ...base, orderNumber: 45, seat: { ...base.seat, label: 'T3' } }],
    total: '520.00',
  });
}
