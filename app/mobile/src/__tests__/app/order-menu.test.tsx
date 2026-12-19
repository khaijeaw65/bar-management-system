import React from 'react';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import OrderMenuScreen from '../../app/order/[visitId]';
import { CartProvider } from '../../lib/order/cart-store';
import * as menuApi from '../../lib/api/menu';
import {
  mockMenuCategories,
  mockMenuItems,
  setMockMenuDelayMs,
  setMockMenuError,
} from '../../mocks/menu';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ visitId: 'aa000000-0000-4000-8000-000000000003', seat: 'T3' }),
}));

function itemId(name: string): string {
  const item = mockMenuItems.items.find((entry) => entry.name === name);
  if (!item) throw new Error(`item ${name} missing`);
  return item.id;
}

function categoryId(name: string): string {
  const category = mockMenuCategories.items.find((entry) => entry.name === name);
  if (!category) throw new Error(`category ${name} missing`);
  return category.id;
}

async function renderMenu() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={queryClient}>
        <CartProvider>
          <OrderMenuScreen />
        </CartProvider>
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

const rowNames = () => screen.queryAllByTestId('menu-row-name').map((node) => node.props.children as string);

const ALL_IN_ORDER = [
  'ช้างดราฟต์',
  'โอลด์แฟชั่น',
  'เนโกรนี',
  'มาร์การิต้า โปร',
  'Jameson ไฮบอล',
  'ค่าเปิดขวด',
];

describe('Order menu screen (AC-3, AC-4, AC-5)', () => {
  beforeEach(() => {
    setMockMenuError(false);
    setMockMenuDelayMs(0);
  });

  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  it('header + rows in category then item sortOrder + "เริ่มต้น" price (AC-3)', async () => {
    await renderMenu();
    expect(screen.getByText('สั่งออเดอร์ — T3')).toBeTruthy();
    await screen.findByTestId(`menu-row-${itemId('ช้างดราฟต์')}`);
    expect(rowNames()).toEqual(ALL_IN_ORDER);

    const multi = within(screen.getByTestId(`menu-row-${itemId('โอลด์แฟชั่น')}`));
    expect(multi.getByText('เริ่มต้น ฿280.00')).toBeTruthy();
    expect(multi.getByText('มีตัวเลือก')).toBeTruthy();
    const single = within(screen.getByTestId(`menu-row-${itemId('ช้างดราฟต์')}`));
    expect(single.getByText('฿120.00')).toBeTruthy();
  });

  it('loading state (AC-3)', async () => {
    setMockMenuDelayMs(80);
    await renderMenu();
    expect(screen.getByTestId('menu-loading')).toBeTruthy();
    await screen.findByTestId(`menu-row-${itemId('ช้างดราฟต์')}`);
    expect(screen.queryByTestId('menu-loading')).toBeNull();
  });

  it('error + retry (AC-3)', async () => {
    setMockMenuError(true);
    await renderMenu();
    expect(await screen.findByText('โหลดเมนูไม่สำเร็จ')).toBeTruthy();
    setMockMenuError(false);
    await fireEvent.press(screen.getByText('ลองอีกครั้ง'));
    await waitFor(() => {
      expect(rowNames()).toEqual(ALL_IN_ORDER);
    });
  });

  it('no result state (AC-3)', async () => {
    await renderMenu();
    await screen.findByTestId(`menu-row-${itemId('ช้างดราฟต์')}`);
    await fireEvent.changeText(screen.getByTestId('menu-search-input'), 'zzzz');
    expect(screen.getByText('ไม่พบเมนูที่ค้นหา')).toBeTruthy();
    expect(rowNames()).toEqual([]);
  });

  it('chips and search filter with no extra request (AC-4)', async () => {
    const itemsSpy = jest.spyOn(menuApi, 'getMenuItems');
    const categoriesSpy = jest.spyOn(menuApi, 'getMenuCategories');
    await renderMenu();
    await screen.findByTestId(`menu-row-${itemId('ช้างดราฟต์')}`);
    const itemCalls = itemsSpy.mock.calls.length;
    const categoryCalls = categoriesSpy.mock.calls.length;

    await fireEvent.press(screen.getByTestId(`category-chip-${categoryId('ค็อกเทล')}`));
    expect(rowNames()).toEqual(['โอลด์แฟชั่น', 'เนโกรนี', 'มาร์การิต้า โปร']);

    await fireEvent.press(screen.getByTestId('category-chip-all'));
    await fireEvent.changeText(screen.getByTestId('menu-search-input'), 'JAME');
    expect(rowNames()).toEqual(['Jameson ไฮบอล']);

    await fireEvent.changeText(screen.getByTestId('menu-search-input'), '');
    expect(rowNames()).toEqual(ALL_IN_ORDER);

    expect(itemsSpy.mock.calls.length).toBe(itemCalls);
    expect(categoriesSpy.mock.calls.length).toBe(categoryCalls);
  });

  it('sold-out and out-of-window rows are labelled and open nothing; charge rows are labelled (AC-5)', async () => {
    await renderMenu();
    await screen.findByTestId(`menu-row-${itemId('ช้างดราฟต์')}`);

    const soldOut = screen.getByTestId(`menu-row-${itemId('เนโกรนี')}`);
    const outOfWindow = screen.getByTestId(`menu-row-${itemId('มาร์การิต้า โปร')}`);
    const charge = screen.getByTestId(`menu-row-${itemId('ค่าเปิดขวด')}`);
    expect(within(soldOut).getByText('หมด')).toBeTruthy();
    expect(within(outOfWindow).getByText('โปร · เริ่ม 22:00')).toBeTruthy();
    expect(within(charge).getByText('ค่าบริการ')).toBeTruthy();

    for (const row of [soldOut, outOfWindow]) {
      await fireEvent.press(row);
      expect(screen.queryByTestId('item-sheet')).toBeNull();
    }

    // control: an available row does open the item sheet
    await fireEvent.press(screen.getByTestId(`menu-row-${itemId('โอลด์แฟชั่น')}`));
    expect(await screen.findByTestId('item-sheet')).toBeTruthy();
  });

  it('a charge row opens the item sheet (BRIEF-075 AC-6, C1)', async () => {
    await renderMenu();
    await fireEvent.press(await screen.findByTestId(`menu-row-${itemId('ค่าเปิดขวด')}`));
    expect(await screen.findByTestId('item-sheet')).toBeTruthy();
  });
});
