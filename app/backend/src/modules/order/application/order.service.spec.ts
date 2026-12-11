import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import type { MenuModifierGroup } from '@bar/contracts';
import type {
  OrderableLookup,
  OrderableVariant,
} from '../../menu/application/menu-catalog.types.js';
import { DomainException } from '../../../common/domain-exception.js';
import { Clock } from '../../../common/clock.js';
import type { StockDeduction } from '../../inventory/domain/stock-ledger.types.js';
import { StockDeductionService } from '../../inventory/application/stock-deduction.service.js';
import { StockBlockedError } from '../../inventory/domain/stock-availability.errors.js';
import { MenuCatalogService } from '../../menu/application/menu-catalog.service.js';
import { NotificationRecipients } from '../../notifications/application/notification-recipients.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { VenueSettingsService } from '../../venue/application/venue-settings.service.js';
import { VisitService } from '../../venue/application/visit.service.js';
import { OrderRepository } from '../domain/order.repository.js';
import type { InsertedOrder } from '../domain/order.types.js';
import { priceLines } from './order-lines.js';
import { OrderQueryService } from './order-query.service.js';
import { OrderService } from './order.service.js';
import { StockEventsPublisher } from './stock-events.publisher.js';
import type { RequestedLine } from './order.types.js';

// The transaction itself is covered by the e2e suite (AC 8); here the decorator only has to call through.
vi.mock('@nestjs-cls/transactional', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nestjs-cls/transactional')>();
  return { ...actual, Transactional: () => () => undefined };
});

const ICE = '11111111-1111-4111-8111-111111111111';
const CHERRY = '22222222-2222-4222-8222-222222222222';
const OTHER = '33333333-3333-4333-8333-333333333333';
const VARIANT = '44444444-4444-4444-8444-444444444444';

const groups: MenuModifierGroup[] = [
  {
    id: '55555555-5555-4555-8555-555555555555',
    name: 'น้ำแข็ง',
    isRequired: true,
    minSelect: 1,
    maxSelect: 1,
    options: [
      { id: ICE, name: 'ปกติ', priceDelta: '0.00', isAvailable: true },
      { id: OTHER, name: 'หมด', priceDelta: '0.00', isAvailable: false },
    ],
  },
  {
    id: '66666666-6666-4666-8666-666666666666',
    name: 'เพิ่ม',
    isRequired: false,
    minSelect: 0,
    maxSelect: 1,
    options: [{ id: CHERRY, name: 'เชอร์รี่', priceDelta: '20.00', isAvailable: true }],
  },
];

const ITEM = '00000000-0000-4000-8000-000000000009';

function variant(overrides: Partial<OrderableVariant> = {}): OrderableVariant {
  return {
    variantId: VARIANT,
    menuItemId: ITEM,
    price: '260.00',
    itemName: 'โอลด์แฟชั่น',
    variantName: 'ปกติ',
    itemType: 'simple',
    kitchenTag: 'bar',
    availableNow: true,
    unavailableReason: null,
    modifierGroups: groups,
    ...overrides,
  };
}

function line(modifierOptionIds: string[]): RequestedLine {
  return {
    variantId: VARIANT,
    quantity: 1,
    modifierOptionIds,
    orderedByName: null,
    notes: null,
  };
}

function lookup(found: OrderableVariant[] = [variant()]): OrderableLookup {
  return { found, missing: [] };
}

describe('priceLines', () => {
  it('snapshots the variant price and a modifier delta', () => {
    const [priced] = priceLines([line([ICE, CHERRY])], lookup());
    expect(priced?.unitPrice).toBe('260.00');
    expect(priced?.modifiers.map((modifier) => modifier.priceDelta)).toEqual(['0.00', '20.00']);
  });

  it('freezes the names and numbers the lines 1 … n in request order', () => {
    const priced = priceLines([line([ICE, CHERRY]), line([ICE]), line([ICE])], lookup());
    expect(priced.map((item) => item.lineNo)).toEqual([1, 2, 3]);
    expect(priced[0]).toMatchObject({ itemName: 'โอลด์แฟชั่น', variantName: 'ปกติ' });
    expect(priced[0]?.modifiers.map((modifier) => modifier.name)).toEqual(['ปกติ', 'เชอร์รี่']);
  });

  it('rejects a required group that was skipped', () => {
    expect(() => priceLines([line([])], lookup())).toThrow(DomainException);
  });

  it('rejects an option from another group', () => {
    const foreign = '77777777-7777-4777-8777-777777777777';
    expect(() => priceLines([line([ICE, foreign])], lookup())).toThrow(DomainException);
  });

  it('rejects an unavailable modifier as sold out', () => {
    try {
      priceLines([line([OTHER])], lookup());
      throw new Error('expected ITEM_UNAVAILABLE');
    } catch (error) {
      expect(error).toBeInstanceOf(DomainException);
      expect((error as DomainException).code).toBe('ITEM_UNAVAILABLE');
      expect((error as DomainException).errorData).toEqual({
        details: [{ variantId: VARIANT, reason: 'sold_out' }],
      });
    }
  });

  it('reports an item outside its window', () => {
    const closed = variant({ availableNow: false, unavailableReason: 'out_of_window' });
    expect(() => priceLines([line([ICE])], lookup([closed]))).toThrow(DomainException);
    try {
      priceLines([line([ICE])], lookup([closed]));
    } catch (error) {
      expect((error as DomainException).errorData).toEqual({
        details: [{ variantId: VARIANT, reason: 'out_of_window' }],
      });
    }
  });
});

describe('OrderService stock deduction (BRIEF-087 P-6, P-10, P-12)', () => {
  const ORDER_ID = '77777777-7777-4777-8777-777777777777';
  const LINE_ID = '88888888-8888-4888-8888-888888888888';
  const VISIT_ID = '99999999-9999-4999-8999-999999999999';
  const STAFF_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const beer: OrderableVariant = {
    variantId: VARIANT,
    menuItemId: ITEM,
    price: '120.00',
    itemName: 'ช้างดราฟต์',
    variantName: 'ปกติ',
    itemType: 'simple',
    kitchenTag: 'bar',
    availableNow: true,
    unavailableReason: null,
    modifierGroups: [],
  };
  const inserted: InsertedOrder = {
    orderId: ORDER_ID,
    lines: [{ orderItemId: LINE_ID, variantId: VARIANT, menuItemId: ITEM, quantity: 2 }],
  };
  const requested: RequestedLine = { variantId: VARIANT, quantity: 2, modifierOptionIds: [], orderedByName: null, notes: null };

  async function setup(failAt: 'insert' | 'deduct' | 'blocked' | null = null) {
    const deduction: StockDeduction = { orderId: ORDER_ID, deltas: [{ itemId: 'jameson', delta: '-90.000' }], crossings: [] };
    const stock = {
      deductForOrder: vi.fn(async () => {
        if (failAt === 'deduct') throw new Error('numeric field overflow');
        if (failAt === 'blocked') throw new StockBlockedError([VARIANT]);
        return deduction;
      }),
      logDeducted: vi.fn(),
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        OrderService,
        {
          provide: OrderRepository,
          useValue: {
            nextNumber: async () => 1,
            insert: async () => {
              if (failAt === 'insert') throw new Error('insert failed');
              return inserted;
            },
          },
        },
        { provide: Clock, useValue: { now: () => new Date('2026-12-11T13:00:00.000Z') } },
        {
          provide: VisitService,
          useValue: { claimForOrder: async () => ({ activated: false, visitId: VISIT_ID, tableSeatId: 'seat-1' }) },
        },
        {
          provide: VenueSettingsService,
          useValue: {
            get: async () => ({ kitchenDisplayEnabled: false }),
            businessDayRule: async () => ({ cutoff: '06:00', previous: null }),
          },
        },
        { provide: MenuCatalogService, useValue: { getOrderable: async () => ({ found: [beer], missing: [] }) } },
        { provide: NotificationsService, useValue: {} },
        { provide: OrderQueryService, useValue: { getById: async () => ({ id: ORDER_ID }) } },
        { provide: NotificationRecipients, useValue: {} },
        { provide: StockDeductionService, useValue: stock },
        { provide: ClsService, useValue: { get: (key: string) => (key === 'userId' ? STAFF_ID : undefined) } },
        { provide: StockEventsPublisher, useValue: { publish: vi.fn(async () => undefined) } },
      ],
    }).compile();
    return { service: moduleRef.get(OrderService), stock, deduction };
  }

  it('(a) a staff order deducts in its transaction with the saved line ids and the CLS user, then logs', async () => {
    const { service, stock, deduction } = await setup();
    await service.place({ visitId: VISIT_ID, items: [requested] });
    expect(stock.deductForOrder).toHaveBeenCalledWith(ORDER_ID, inserted.lines, STAFF_ID);
    expect(stock.logDeducted).toHaveBeenCalledWith(deduction);
  });

  it('(b) a guest order deducts with no actor', async () => {
    const { service, stock } = await setup();
    await service.placeAsGuest({
      guestSessionId: 'guest-1',
      tableSeatId: 'seat-1',
      visitId: VISIT_ID,
      items: [requested],
      bindVisit: async () => undefined,
    });
    expect(stock.deductForOrder).toHaveBeenCalledWith(ORDER_ID, inserted.lines, null);
    expect(stock.logDeducted).toHaveBeenCalledTimes(1);
  });

  it.each(['insert', 'deduct'] as const)('(c) when %s fails, nothing is logged', async (failAt) => {
    const { service, stock } = await setup(failAt);
    await expect(service.place({ visitId: VISIT_ID, items: [requested] })).rejects.toThrow();
    expect(stock.logDeducted).not.toHaveBeenCalled();
  });

  it('(d) translates StockBlockedError into 409 ITEM_UNAVAILABLE out_of_stock outside the transaction (BRIEF-090 P-5)', async () => {
    const { service, stock } = await setup('blocked');
    try {
      await service.place({ visitId: VISIT_ID, items: [requested] });
      throw new Error('expected DomainException');
    } catch (error) {
      expect(error).toBeInstanceOf(DomainException);
      expect((error as DomainException).code).toBe('ITEM_UNAVAILABLE');
      expect((error as DomainException).getStatus()).toBe(409);
      expect((error as DomainException).errorData).toEqual({
        details: [{ variantId: VARIANT, reason: 'out_of_stock' }],
      });
    }
    expect(stock.logDeducted).not.toHaveBeenCalled();
  });
});
