import { MenuCategoryListSchema, MenuItemListSchema, TableListSchema } from '@bar/contracts';
import { mockMenuCategories, mockMenuItems } from '../../mocks/menu';
import { mockTables } from '../../mocks/tables';

describe('order-entry mock fixtures (AC-8)', () => {
  it('pass the contracts schemas', () => {
    expect(MenuCategoryListSchema.safeParse(mockMenuCategories).success).toBe(true);
    expect(MenuItemListSchema.safeParse(mockMenuItems).success).toBe(true);
    expect(TableListSchema.safeParse(mockTables).success).toBe(true);
  });

  it('cover sold-out, out-of-window, charge and multi-variant items', () => {
    const items = mockMenuItems.items;
    expect(items.filter((item) => item.unavailableReason === 'sold_out' && !item.availableNow)).toHaveLength(1);
    expect(items.filter((item) => item.unavailableReason === 'out_of_window' && !item.availableNow)).toHaveLength(1);
    expect(items.filter((item) => item.itemType === 'charge')).toHaveLength(1);

    const multi = items.filter((item) => new Set(item.variants.map((variant) => variant.price)).size > 1);
    expect(multi.length).toBeGreaterThanOrEqual(1);
    // basePrice = lowest variant price (menu-write.service.ts:206)
    for (const item of multi) {
      const lowest = Math.min(...item.variants.map((variant) => Number(variant.price)));
      expect(Number(item.basePrice)).toBe(lowest);
    }
  });

  it('every item points at a listed category', () => {
    const categoryIds = new Set(mockMenuCategories.items.map((category) => category.id));
    for (const item of mockMenuItems.items) {
      expect(categoryIds.has(item.categoryId)).toBe(true);
    }
  });

  it('tables cover counter + table seats, seated and free', () => {
    const kinds = new Set(mockTables.items.map((seat) => seat.kind));
    expect(kinds).toEqual(new Set(['counter', 'table']));
    expect(mockTables.items.some((seat) => seat.currentVisit !== null)).toBe(true);
    expect(mockTables.items.some((seat) => seat.currentVisit === null)).toBe(true);
  });
});
