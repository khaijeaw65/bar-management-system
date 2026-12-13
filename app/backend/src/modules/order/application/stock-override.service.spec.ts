import { Logger } from '@nestjs/common';
import type { MenuItem } from '@bar/contracts';
import type { Clock } from '../../../common/clock.js';
import type { StockAvailabilityService } from '../../inventory/application/stock-availability.service.js';
import type { CreateOverrideResult } from '../../inventory/domain/stock-availability.types.js';
import type { MenuCatalogService } from '../../menu/application/menu-catalog.service.js';
import type { StockEventsPublisher } from './stock-events.publisher.js';
import { StockOverrideService } from './stock-override.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nestjs-cls/transactional')>();
  return { ...actual, Transactional: () => () => undefined };
});

const MENU_ID = '11111111-1111-4111-8111-111111111111';
const VARIANT_ID = '22222222-2222-4222-8222-222222222222';
const JAMESON_ID = '33333333-3333-4333-8333-333333333333';
const STAFF_ID = '44444444-4444-4444-8444-444444444444';
const NOW = new Date('2026-12-11T14:00:00.000Z');

const MENU_ITEM: MenuItem = {
  id: MENU_ID,
  categoryId: MENU_ID,
  name: 'ช้างดราฟต์',
  description: null,
  imageUrl: null,
  itemType: 'simple',
  station: 'bar',
  isPromo: false,
  basePrice: '120.00',
  sortOrder: 1,
  availableNow: false,
  unavailableReason: 'out_of_stock',
  windows: [],
  variants: [
    {
      id: VARIANT_ID,
      name: 'ปกติ',
      price: '120.00',
      isAvailable: true,
      modifierGroups: [],
    },
  ],
  updatedAt: NOW.toISOString(),
};

describe('StockOverrideService (BRIEF-090 P-10, P-15)', () => {
  it('takes the menu share lock (getOrderable lock: share) before createOverride, then publishes and logs', async () => {
    const order: string[] = [];
    const getOrderable = vi.fn(async () => {
      order.push('menu:share');
      return { found: [], missing: [] };
    });
    const createOverride = vi.fn(async (): Promise<CreateOverrideResult> => {
      order.push('stock:override');
      return {
        overrides: [
          {
            id: '55555555-5555-4555-8555-555555555555',
            inventoryItemId: JAMESON_ID,
            systemQty: '0.000',
            claimedQty: null,
            createdAt: NOW.toISOString(),
          },
        ],
        insertedItemIds: [JAMESON_ID],
        systemQty: ['0.000'],
        claimedQty: null,
      };
    });
    const publishByInventoryItems = vi.fn(async () => {
      order.push('publish');
    });
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const service = new StockOverrideService(
      { getItem: vi.fn(async () => MENU_ITEM), getOrderable } as unknown as MenuCatalogService,
      { createOverride } as unknown as StockAvailabilityService,
      { publishByInventoryItems } as unknown as StockEventsPublisher,
      { now: () => NOW } as Clock,
    );

    const result = await service.create({ menuItemId: MENU_ID }, STAFF_ID);

    expect(order).toEqual(['menu:share', 'stock:override', 'publish']);
    expect(getOrderable).toHaveBeenCalledWith([VARIANT_ID], NOW, { lock: 'share' });
    expect(publishByInventoryItems).toHaveBeenCalledWith([JAMESON_ID]);
    expect(result.menuItemId).toBe(MENU_ID);
    expect(result.overrides).toHaveLength(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('stock.override'));
    log.mockRestore();
  });

  it('still resolves when the after-commit publisher rejects (BRIEF-114 P-2)', async () => {
    const publishByInventoryItems = vi.fn(async () => {
      throw new Error('socket adapter down');
    });
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const service = new StockOverrideService(
      {
        getItem: vi.fn(async () => MENU_ITEM),
        getOrderable: vi.fn(async () => ({ found: [], missing: [] })),
      } as unknown as MenuCatalogService,
      {
        createOverride: vi.fn(async (): Promise<CreateOverrideResult> => ({
          overrides: [
            {
              id: '55555555-5555-4555-8555-555555555555',
              inventoryItemId: JAMESON_ID,
              systemQty: '0.000',
              claimedQty: '700.000',
              createdAt: NOW.toISOString(),
            },
          ],
          insertedItemIds: [JAMESON_ID],
          systemQty: ['0.000'],
          claimedQty: '700.000',
        })),
      } as unknown as StockAvailabilityService,
      { publishByInventoryItems } as unknown as StockEventsPublisher,
      { now: () => NOW } as Clock,
    );

    const result = await service.create({ menuItemId: MENU_ID, claimedQty: '700' }, STAFF_ID);

    expect(result.menuItemId).toBe(MENU_ID);
    expect(result.overrides).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
    log.mockRestore();
  });

  it('does not publish or log when no new override row was inserted', async () => {
    const publishByInventoryItems = vi.fn(async () => undefined);
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const service = new StockOverrideService(
      {
        getItem: vi.fn(async () => MENU_ITEM),
        getOrderable: vi.fn(async () => ({ found: [], missing: [] })),
      } as unknown as MenuCatalogService,
      {
        createOverride: vi.fn(async (): Promise<CreateOverrideResult> => ({
          overrides: [],
          insertedItemIds: [],
          systemQty: [],
          claimedQty: null,
        })),
      } as unknown as StockAvailabilityService,
      { publishByInventoryItems } as unknown as StockEventsPublisher,
      { now: () => NOW } as Clock,
    );

    const result = await service.create({ menuItemId: MENU_ID }, STAFF_ID);

    expect(result).toEqual({ menuItemId: MENU_ID, overrides: [] });
    expect(publishByInventoryItems).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
