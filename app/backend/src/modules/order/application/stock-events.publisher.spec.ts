import { Logger } from '@nestjs/common';
import { MENU_AVAILABILITY_CHANGED, STOCK_LOW, type MenuItem } from '@bar/contracts';
import type { Clock } from '../../../common/clock.js';
import type { StockAvailabilityService } from '../../inventory/application/stock-availability.service.js';
import type { StockChangeSink } from '../../inventory/domain/stock-availability.types.js';
import type { StockCrossing } from '../../inventory/domain/stock-ledger.types.js';
import type { MenuCatalogService } from '../../menu/application/menu-catalog.service.js';
import type { OrderableVariant } from '../../menu/application/menu-catalog.types.js';
import type { NotificationsService } from '../../notifications/notifications.service.js';
import { StockEventsPublisher } from './stock-events.publisher.js';

const NOW = new Date('2026-12-11T14:00:00.000Z');
const JAMESON = '11111111-1111-4111-8111-111111111111';
const VARIANT_1 = '22222222-2222-4222-8222-222222222222';
const VARIANT_2 = '22222222-2222-4222-8222-222222222223';
const MENU_1 = '33333333-3333-4333-8333-333333333333';
const MENU_2 = '33333333-3333-4333-8333-333333333334';

function makeMenuItem(id: string, name: string, availableNow: boolean, unavailableReason: MenuItem['unavailableReason']): MenuItem {
  return {
    id,
    categoryId: MENU_1,
    name,
    description: null,
    imageUrl: null,
    itemType: 'simple',
    station: 'bar',
    isPromo: false,
    basePrice: '120.00',
    sortOrder: 1,
    availableNow,
    unavailableReason,
    windows: [],
    variants: [],
    updatedAt: NOW.toISOString(),
  };
}

function makeOrderable(variantId: string, menuItemId: string): OrderableVariant {
  return {
    variantId,
    menuItemId,
    price: '120.00',
    itemName: 'ช้างดราฟต์',
    variantName: 'ปกติ',
    itemType: 'simple',
    kitchenTag: 'bar',
    availableNow: true,
    unavailableReason: null,
    modifierGroups: [],
  };
}

describe('StockEventsPublisher (BRIEF-090 P-1, P-8, P-9, P-16)', () => {
  const emitted: Array<{ event: string; payload: unknown }> = [];
  let registeredSink: StockChangeSink | null = null;
  let variantsUsing: ReturnType<typeof vi.fn>;
  let getOrderable: ReturnType<typeof vi.fn>;
  let getItem: ReturnType<typeof vi.fn>;
  let publisher: StockEventsPublisher;

  beforeEach(() => {
    emitted.length = 0;
    registeredSink = null;
    variantsUsing = vi.fn(async () => [VARIANT_1, VARIANT_2]);
    getOrderable = vi.fn(async () => ({
      found: [makeOrderable(VARIANT_1, MENU_1), makeOrderable(VARIANT_2, MENU_2)],
      missing: [],
    }));
    getItem = vi.fn(async (id: string) =>
      id === MENU_1
        ? makeMenuItem(MENU_1, 'ช้างดราฟต์', false, 'out_of_stock')
        : makeMenuItem(MENU_2, 'โอลด์แฟชั่น', true, null),
    );
    const stockAvailability = {
      registerChangeSink: vi.fn((sink: StockChangeSink) => {
        registeredSink = sink;
      }),
      variantsUsing,
    } as unknown as StockAvailabilityService;
    const menu = { getOrderable, getItem } as unknown as MenuCatalogService;
    const notifications = {
      emitToStaff: vi.fn((event: string, payload: unknown) => {
        emitted.push({ event, payload });
      }),
    } as unknown as NotificationsService;
    const clock: Clock = { now: () => NOW };
    publisher = new StockEventsPublisher(stockAvailability, menu, notifications, clock);
  });

  it('emits stock.low out and menu.availability_changed (using plain getOrderable without lock) on 0-crossing', async () => {
    const crossing: StockCrossing = {
      inventoryItemId: JAMESON,
      name: 'Jameson',
      before: '45.000',
      after: '0.000',
      lowStockThreshold: '100.000',
      auto86Tracked: true,
      lowTracked: true,
    };

    await publisher.publish({ crossings: [crossing] });

    expect(getOrderable).toHaveBeenCalledWith([VARIANT_1, VARIANT_2], NOW);
    expect(emitted).toEqual([
      {
        event: STOCK_LOW,
        payload: {
          inventoryItemId: JAMESON,
          name: 'Jameson',
          quantityOnHand: '0.000',
          lowStockThreshold: '100.000',
          status: 'out',
        },
      },
      {
        event: MENU_AVAILABILITY_CHANGED,
        payload: {
          menuItemId: MENU_1,
          name: 'ช้างดราฟต์',
          isAvailable: false,
          reason: 'out_of_stock',
          autoVoided: [],
          notVoided: [],
        },
      },
      {
        event: MENU_AVAILABILITY_CHANGED,
        payload: {
          menuItemId: MENU_2,
          name: 'โอลด์แฟชั่น',
          isAvailable: true,
          reason: null,
          autoVoided: [],
          notVoided: [],
        },
      },
    ]);
  });

  it('skips skipMenuItemId and emits stock.low low without availability event when crossing threshold > 0', async () => {
    const thresholdCrossing: StockCrossing = {
      inventoryItemId: JAMESON,
      name: 'Jameson',
      before: '145.000',
      after: '100.000',
      lowStockThreshold: '100.000',
      auto86Tracked: false,
      lowTracked: true,
    };
    await publisher.publish({ crossings: [thresholdCrossing] });
    expect(emitted).toEqual([
      {
        event: STOCK_LOW,
        payload: {
          inventoryItemId: JAMESON,
          name: 'Jameson',
          quantityOnHand: '100.000',
          lowStockThreshold: '100.000',
          status: 'low',
        },
      },
    ]);

    emitted.length = 0;
    const restoreCrossing: StockCrossing = {
      inventoryItemId: JAMESON,
      name: 'Jameson',
      before: '0.000',
      after: '45.000',
      lowStockThreshold: '100.000',
      auto86Tracked: true,
      lowTracked: true,
    };
    await publisher.publish({ crossings: [restoreCrossing] }, MENU_1);
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.payload).toMatchObject({ menuItemId: MENU_2 });
  });

  it('registers the inventory change sink on module init (P-1, P-16)', async () => {
    publisher.onModuleInit();
    expect(registeredSink).not.toBeNull();
    await registeredSink?.itemChanged(JAMESON);
    expect(emitted.filter((entry) => entry.event === MENU_AVAILABILITY_CHANGED)).toHaveLength(2);
  });

  it('publishes stock moved by an open, undo or adjustment through the same sink (BRIEF-094 P-11)', async () => {
    publisher.onModuleInit();
    const outCrossing: StockCrossing = {
      inventoryItemId: JAMESON,
      name: 'Jameson',
      before: '100.000',
      after: '0.000',
      lowStockThreshold: '100.000',
      auto86Tracked: true,
      lowTracked: true,
    };
    await registeredSink?.stockChanged({ crossings: [outCrossing] });
    expect(emitted.filter((entry) => entry.event === STOCK_LOW)).toHaveLength(1);
    expect(emitted.filter((entry) => entry.event === MENU_AVAILABILITY_CHANGED)).toHaveLength(2);
  });

  it('catches and logs warn without throwing when a menu read fails (P-9)', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    getItem.mockRejectedValueOnce(new Error('db unavailable'));

    await expect(publisher.publishItems([MENU_1])).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('publishByInventoryItems emits for every affected menu item and catches read failures (BRIEF-114 P-2)', async () => {
    await publisher.publishByInventoryItems([JAMESON]);
    expect(emitted.filter((entry) => entry.event === MENU_AVAILABILITY_CHANGED)).toHaveLength(2);

    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    variantsUsing.mockRejectedValueOnce(new Error('db unavailable'));
    await expect(publisher.publishByInventoryItems([JAMESON])).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
