import { StockLowPayloadSchema } from '../events/stock.js';
import {
  ContainerOpenResultSchema,
  CreateInventoryItemSchema,
  CreateLossExplanationSchema,
  CreateStockAdjustmentSchema,
  InventoryTransactionListSchema,
  InventoryTransactionQuerySchema,
  OpenContainerRequestSchema,
  StockLossListSchema,
  StockLossQuerySchema,
  CreateStockOverrideRequestSchema,
  InventoryItemListQuerySchema,
  InventoryItemListSchema,
  InventoryItemSchema,
  MenuItemRecipesSchema,
  RecipeSchema,
  ReplaceRecipeRequestSchema,
  StockOverrideListSchema,
  UpdateInventoryItemSchema,
  PutStockCountSchema,
  SignedMoneySchema,
  StockCountCurrentSchema,
  StockCountResultSchema,
  CheckStockOverrideSchema,
  StockOverrideQuerySchema,
  StockOverrideRowListSchema,
} from './stock.js';

const bourbon = {
  name: '  Bulleit Bourbon ',
  category: 'A',
  unit: 'ml',
  containerName: 'ขวด',
  containerSize: '700',
  lowStockThreshold: '1400',
  auto86Enabled: true,
  purchaseUnit: 'ลัง',
  unitsPerPurchase: '4200',
  openingQty: '2800',
  openingUnitCost: '1.2857',
};

const napkins = {
  name: 'Napkins',
  category: 'C',
  unit: 'piece',
  containerName: null,
  containerSize: null,
  lowStockThreshold: null,
  auto86Enabled: false,
  purchaseUnit: null,
  unitsPerPurchase: null,
};

function paths(result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[] }> } }): string[] {
  return (result.error?.issues ?? []).map((issue) => issue.path.join('.'));
}

describe('CreateInventoryItemSchema', () => {
  it('accepts an item with opening stock and trims the name', () => {
    const parsed = CreateInventoryItemSchema.parse(bourbon);
    expect(parsed.name).toBe('Bulleit Bourbon');
    expect(parsed.openingQty).toBe('2800');
  });

  it('accepts an item with both opening fields omitted, or opening 0 with a null cost', () => {
    const { openingQty: _qty, openingUnitCost: _cost, ...noOpening } = bourbon;
    expect(CreateInventoryItemSchema.safeParse(noOpening).success).toBe(true);
    expect(CreateInventoryItemSchema.safeParse({ ...noOpening, openingQty: '0', openingUnitCost: null }).success).toBe(true);
    expect(CreateInventoryItemSchema.safeParse(napkins).success).toBe(true);
  });

  it.each([
    ['1 empty name', { ...bourbon, name: '   ' }, 'name'],
    ['2 container size 0', { ...bourbon, containerSize: '0' }, 'containerSize'],
    ['3 name without size', { ...bourbon, containerSize: null }, 'containerSize'],
    ['3 size without name', { ...bourbon, containerName: null }, 'containerSize'],
    ['4 purchase unit without units', { ...bourbon, unitsPerPurchase: null }, 'unitsPerPurchase'],
    ['4 units without purchase unit', { ...bourbon, purchaseUnit: null }, 'unitsPerPurchase'],
    ['5 negative threshold', { ...bourbon, lowStockThreshold: '-1' }, 'lowStockThreshold'],
    ['6 opening without cost', { ...bourbon, openingUnitCost: undefined }, 'openingUnitCost'],
    ['7 cost with opening 0', { ...bourbon, openingQty: '0' }, 'openingUnitCost'],
    ['7 cost without opening', { ...bourbon, openingQty: undefined }, 'openingUnitCost'],
    ['8 C with opening', { ...napkins, openingQty: '10', openingUnitCost: '1' }, 'openingQty'],
    ['8 C with threshold', { ...napkins, lowStockThreshold: '10' }, 'lowStockThreshold'],
    ['8 C with auto-86', { ...napkins, auto86Enabled: true }, 'auto86Enabled'],
  ])('rejects rule %s', (_label, body, path) => {
    const result = CreateInventoryItemSchema.safeParse(body);
    expect(result.success).toBe(false);
    expect(paths(result)).toContain(path);
  });

  it('rejects too many decimals and requires auto86Enabled', () => {
    expect(CreateInventoryItemSchema.safeParse({ ...bourbon, openingQty: '1.0001' }).success).toBe(false);
    expect(CreateInventoryItemSchema.safeParse({ ...bourbon, openingUnitCost: '1.23456' }).success).toBe(false);
    expect(paths(CreateInventoryItemSchema.safeParse({ ...bourbon, auto86Enabled: undefined }))).toContain('auto86Enabled');
  });
});

describe('UpdateInventoryItemSchema', () => {
  it('takes the whole form without the opening fields', () => {
    const { openingQty: _qty, openingUnitCost: _cost, ...form } = bourbon;
    const parsed = UpdateInventoryItemSchema.parse({ ...form, openingQty: '5' });
    expect(parsed).not.toHaveProperty('openingQty');
    expect(UpdateInventoryItemSchema.safeParse({ ...form, purchaseUnit: undefined }).success).toBe(false);
  });

  it('applies the pair and category C rules', () => {
    expect(paths(UpdateInventoryItemSchema.safeParse({ ...napkins, auto86Enabled: true }))).toContain('auto86Enabled');
    expect(paths(UpdateInventoryItemSchema.safeParse({ ...napkins, containerName: 'ถุง' }))).toContain('containerSize');
  });
});

describe('InventoryItemSchema', () => {
  it('accepts the DB scale and a null status for category C', () => {
    const item = {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Napkins',
      category: 'C',
      unit: 'piece',
      containerName: null,
      containerSize: null,
      quantityOnHand: '-2.000',
      lowStockThreshold: null,
      auto86Enabled: false,
      purchaseUnit: null,
      unitsPerPurchase: null,
      averageCost: null,
      isActive: true,
      status: null,
      createdAt: '2026-12-11T05:00:00.000Z',
      updatedAt: '2026-12-11T05:00:00.000Z',
    };
    expect(InventoryItemSchema.safeParse(item).success).toBe(true);
    expect(InventoryItemSchema.safeParse({ ...item, quantityOnHand: '2' }).success).toBe(false);
  });
});

describe('InventoryItemListSchema (BRIEF-102 P-2, P-3)', () => {
  const listed = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Jameson',
    category: 'A',
    unit: 'ml',
    containerName: 'ขวด',
    containerSize: '700.000',
    quantityOnHand: '1400.000',
    lowStockThreshold: '100.000',
    auto86Enabled: true,
    purchaseUnit: null,
    unitsPerPurchase: null,
    averageCost: '1.0000',
    isActive: true,
    status: 'ok',
    createdAt: '2026-12-11T05:00:00.000Z',
    updatedAt: '2026-12-11T05:00:00.000Z',
    sinceOpen: { used: '100.000', size: '700.000' },
  };

  it('accepts an item with or without averageCost, with sinceOpen or null', () => {
    const { averageCost: _cost, ...withoutCost } = listed;
    expect(InventoryItemListSchema.safeParse([listed, { ...withoutCost, sinceOpen: null }]).success).toBe(true);
  });

  it('needs sinceOpen on every item, at DB scale', () => {
    const { sinceOpen: _since, ...withoutSince } = listed;
    expect(InventoryItemListSchema.safeParse([withoutSince]).success).toBe(false);
    expect(InventoryItemListSchema.safeParse([{ ...listed, sinceOpen: { used: '100', size: '700.000' } }]).success).toBe(false);
  });

  it('leaves the write shape unchanged: averageCost stays required there', () => {
    const { averageCost: _cost, sinceOpen: _since, ...withoutCost } = listed;
    expect(InventoryItemSchema.safeParse(withoutCost).success).toBe(false);
  });
});

describe('InventoryItemListQuerySchema', () => {
  it('accepts category, status=low and a trimmed q', () => {
    expect(InventoryItemListQuerySchema.parse({ category: 'A', status: 'low', q: ' jam ' })).toEqual({
      category: 'A',
      status: 'low',
      q: 'jam',
    });
  });

  it('rejects an unknown category or status', () => {
    expect(InventoryItemListQuerySchema.safeParse({ category: 'X' }).success).toBe(false);
    expect(InventoryItemListQuerySchema.safeParse({ status: 'ok' }).success).toBe(false);
  });
});

describe('ReplaceRecipeRequestSchema', () => {
  const jameson = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b11';
  const lime = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b22';

  it('accepts lines and an empty list', () => {
    expect(ReplaceRecipeRequestSchema.parse({ lines: [{ inventoryItemId: jameson, quantity: '45' }] })).toEqual({
      lines: [{ inventoryItemId: jameson, quantity: '45' }],
    });
    expect(ReplaceRecipeRequestSchema.parse({ lines: [] })).toEqual({ lines: [] });
  });

  it.each(['0', '-1', 'abc', '1.2345'])('rejects quantity %s', (quantity) => {
    expect(ReplaceRecipeRequestSchema.safeParse({ lines: [{ inventoryItemId: jameson, quantity }] }).success).toBe(false);
  });

  it('rejects the same item twice and more than 50 lines', () => {
    const twice = { lines: [{ inventoryItemId: jameson, quantity: '45' }, { inventoryItemId: jameson, quantity: '30' }] };
    expect(ReplaceRecipeRequestSchema.safeParse(twice).success).toBe(false);
    const many = { lines: Array.from({ length: 51 }, () => ({ inventoryItemId: lime, quantity: '1' })) };
    expect(ReplaceRecipeRequestSchema.safeParse(many).success).toBe(false);
  });
});

describe('RecipeSchema', () => {
  it('accepts quantities at DB scale only', () => {
    const variantId = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b33';
    const inventoryItemId = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b11';
    expect(RecipeSchema.safeParse({ variantId, lines: [{ inventoryItemId, quantity: '45.000' }] }).success).toBe(true);
    expect(RecipeSchema.safeParse({ variantId, lines: [{ inventoryItemId, quantity: '45' }] }).success).toBe(false);
  });
});

describe('MenuItemRecipesSchema (BRIEF-099 P-1)', () => {
  const menuItemId = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b44';
  const variantId = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b33';
  const line = {
    inventoryItemId: '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b11',
    name: 'Gin',
    category: 'A',
    unit: 'ml',
    containerName: 'ขวด',
    containerSize: '700.000',
    quantity: '30.000',
    isActive: true,
  };

  it('accepts variants with lines and an empty variant', () => {
    const body = { menuItemId, variants: [{ variantId, lines: [line] }, { variantId: menuItemId, lines: [] }] };
    expect(MenuItemRecipesSchema.safeParse(body).success).toBe(true);
  });

  it('accepts a line without a container', () => {
    const loose = { ...line, unit: 'piece', containerName: null, containerSize: null };
    expect(MenuItemRecipesSchema.safeParse({ menuItemId, variants: [{ variantId, lines: [loose] }] }).success).toBe(true);
  });

  it('rejects a quantity not at DB scale', () => {
    const body = { menuItemId, variants: [{ variantId, lines: [{ ...line, quantity: '30' }] }] };
    expect(MenuItemRecipesSchema.safeParse(body).success).toBe(false);
  });
});

describe('Stock override schemas and stock.low payload (BRIEF-090 P-8, P-11)', () => {
  const menuItemId = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b44';
  const inventoryItemId = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b11';
  const overrideId = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b55';

  it('accepts CreateStockOverrideRequest with or without positive claimedQty and rejects <= 0', () => {
    expect(CreateStockOverrideRequestSchema.parse({ menuItemId })).toEqual({ menuItemId });
    expect(CreateStockOverrideRequestSchema.parse({ menuItemId, claimedQty: '700' })).toEqual({
      menuItemId,
      claimedQty: '700',
    });
    expect(CreateStockOverrideRequestSchema.safeParse({ menuItemId, claimedQty: '0' }).success).toBe(false);
    expect(CreateStockOverrideRequestSchema.safeParse({ menuItemId, claimedQty: '-5' }).success).toBe(false);
  });

  it('validates StockOverrideListSchema with DB-scale quantities', () => {
    const list = {
      menuItemId,
      overrides: [
        {
          id: overrideId,
          inventoryItemId,
          systemQty: '0.000',
          claimedQty: '700.000',
          createdAt: '2026-12-11T05:00:00.000Z',
        },
      ],
    };
    expect(StockOverrideListSchema.parse(list)).toEqual(list);
    expect(StockOverrideListSchema.parse({ menuItemId, overrides: [] })).toEqual({ menuItemId, overrides: [] });
  });

  it('validates StockLowPayloadSchema for low and out', () => {
    expect(
      StockLowPayloadSchema.parse({
        inventoryItemId,
        name: 'Jameson',
        quantityOnHand: '100.000',
        lowStockThreshold: '100.000',
        status: 'low',
      }).status,
    ).toBe('low');
    expect(
      StockLowPayloadSchema.parse({
        inventoryItemId,
        name: 'Jameson',
        quantityOnHand: '0.000',
        lowStockThreshold: null,
        status: 'out',
      }).status,
    ).toBe('out');
    expect(
      StockLowPayloadSchema.safeParse({
        inventoryItemId,
        name: 'Jameson',
        quantityOnHand: '100.000',
        lowStockThreshold: '100.000',
        status: 'ok',
      }).success,
    ).toBe(false);
  });
});

describe('BRIEF-094 stock open / loss / adjust contracts', () => {
  const id = '11111111-1111-4111-8111-111111111111';

  it('requires a uuid clientKey to open', () => {
    expect(OpenContainerRequestSchema.safeParse({ clientKey: id }).success).toBe(true);
    expect(OpenContainerRequestSchema.safeParse({ clientKey: 'tap-1' }).success).toBe(false);
  });

  it('accepts a first open (previous null) and a measured previous container', () => {
    expect(ContainerOpenResultSchema.parse({ id, openedAt: '2026-12-11T09:00:00.000Z', previous: null }).previous).toBeNull();
    const measured = {
      used: '600.000',
      size: '700.000',
      missing: '100.000',
      pct: '14.29',
      overThreshold: true,
      soldBeyond: false,
    };
    expect(ContainerOpenResultSchema.parse({ id, openedAt: '2026-12-11T09:00:00.000Z', previous: measured }).previous).toEqual(
      measured,
    );
    expect(
      ContainerOpenResultSchema.safeParse({ id, openedAt: '2026-12-11T09:00:00.000Z', previous: { ...measured, pct: 14.29 } })
        .success,
    ).toBe(false);
  });

  it('needs a note for reason other, on explanations and adjustments alike', () => {
    expect(CreateLossExplanationSchema.safeParse({ qty: '10', reason: 'other' }).success).toBe(false);
    expect(CreateLossExplanationSchema.safeParse({ qty: '10', reason: 'other', note: '   ' }).success).toBe(false);
    expect(CreateLossExplanationSchema.parse({ qty: '10', reason: 'other', note: ' ชิม ' }).note).toBe('ชิม');
    expect(CreateLossExplanationSchema.safeParse({ qty: '10', reason: 'spill' }).success).toBe(true);
    const adjust = { direction: 'out', qty: '10', reason: 'other', clientKey: id };
    expect(CreateStockAdjustmentSchema.safeParse(adjust).success).toBe(false);
    expect(CreateStockAdjustmentSchema.safeParse({ ...adjust, note: 'นับผิด' }).success).toBe(true);
  });

  it('rejects zero quantities, unknown reasons and directions', () => {
    expect(CreateLossExplanationSchema.safeParse({ qty: '0', reason: 'spill' }).success).toBe(false);
    expect(CreateLossExplanationSchema.safeParse({ qty: '5', reason: 'theft' }).success).toBe(false);
    expect(
      CreateStockAdjustmentSchema.safeParse({ direction: 'sideways', qty: '1', reason: 'spill', clientKey: id }).success,
    ).toBe(false);
  });

  it('parses the loss and history queries', () => {
    expect(StockLossQuerySchema.parse({ from: '2026-12-01', to: '2026-12-07', flagged: 'true' })).toEqual({
      from: '2026-12-01',
      to: '2026-12-07',
      flagged: 'true',
    });
    expect(StockLossQuerySchema.safeParse({ from: '1/12/2026' }).success).toBe(false);
    expect(InventoryTransactionQuerySchema.safeParse({ type: 'adjustment', itemId: id }).success).toBe(true);
    expect(InventoryTransactionQuerySchema.safeParse({ type: 'void' }).success).toBe(false);
  });

  it('carries money as a 2-decimal string in the loss list and a nullable cursor in history', () => {
    const row = {
      inventoryItemId: id,
      name: 'Jameson',
      unit: 'ml',
      opens: 1,
      used: '600.000',
      missing: '100.000',
      explained: '40.000',
      unmetQty: '0.000',
      unaccounted: '60.000',
      unaccountedValue: '60.00',
      flagged: true,
      overThreshold: true,
      soldBeyond: false,
    };
    expect(StockLossListSchema.safeParse({ items: [row] }).success).toBe(true);
    // BRIEF-106 P-1: both flags are required booleans.
    const { soldBeyond: _dropped, ...withoutFlag } = row;
    expect(StockLossListSchema.safeParse({ items: [withoutFlag] }).success).toBe(false);
    expect(StockLossListSchema.safeParse({ items: [{ ...row, unaccountedValue: 60 }] }).success).toBe(false);
    expect(InventoryTransactionListSchema.parse({ items: [], nextCursor: null }).nextCursor).toBeNull();
  });

});

describe('BRIEF-096 stock count contracts', () => {
  const id = '11111111-1111-4111-8111-111111111111';

  it('BRIEF-096 P-1: a count PUT takes ≥ 0 quantities or null, each item once, at most 500 lines', () => {
    const other = '22222222-2222-4222-8222-222222222222';
    expect(PutStockCountSchema.safeParse({ lines: [{ inventoryItemId: id, countedQty: '980' }] }).success).toBe(true);
    expect(PutStockCountSchema.safeParse({ lines: [{ inventoryItemId: id, countedQty: null }] }).success).toBe(true);
    expect(PutStockCountSchema.safeParse({ lines: [{ inventoryItemId: id, countedQty: '0' }] }).success).toBe(true);
    expect(PutStockCountSchema.safeParse({ lines: [{ inventoryItemId: id, countedQty: '-1' }] }).success).toBe(false);
    const twice = [
      { inventoryItemId: id, countedQty: '1' },
      { inventoryItemId: id, countedQty: '2' },
    ];
    expect(PutStockCountSchema.safeParse({ lines: twice }).success).toBe(false);
    const line = { inventoryItemId: other, countedQty: '1' };
    const distinct = (n: number) =>
      Array.from({ length: n }, (_, index) => ({ ...line, inventoryItemId: `${other.slice(0, 24)}${String(index).padStart(12, '0')}` }));
    expect(PutStockCountSchema.safeParse({ lines: distinct(500) }).success).toBe(true);
    expect(PutStockCountSchema.safeParse({ lines: distinct(501) }).success).toBe(false);
  });

  it('BRIEF-096 P-4: signed money allows a minus sign and still needs 2 decimals', () => {
    expect(SignedMoneySchema.safeParse('-60.00').success).toBe(true);
    expect(SignedMoneySchema.safeParse('0.00').success).toBe(true);
    expect(SignedMoneySchema.safeParse('-60').success).toBe(false);
    expect(SignedMoneySchema.safeParse(-60).success).toBe(false);
  });

  it('BRIEF-096 P-2 / P-5: current is a draft, a variance or null; a draft never carries a system quantity', () => {
    const draft = {
      id,
      status: 'draft',
      countedBy: { staffId: id, displayName: 'Manager M' },
      lines: [{ inventoryItemId: id, name: 'Jameson', unit: 'ml', countedQty: null }],
    };
    const variance = {
      id,
      status: 'submitted',
      submittedAt: '2026-12-11T13:00:00.000Z',
      lines: [
        {
          inventoryItemId: id,
          name: 'Jameson',
          unit: 'ml',
          countedQty: '980.000',
          systemQty: '1000.000',
          difference: '-20.000',
          differenceValue: '-20.00',
        },
      ],
      totalDifferenceValue: '-20.00',
    };
    expect(StockCountCurrentSchema.parse(draft)).toEqual(draft);
    expect(StockCountCurrentSchema.parse(variance)).toEqual(variance);
    expect(StockCountCurrentSchema.parse(null)).toBeNull();
    expect(StockCountCurrentSchema.safeParse({ ...variance, status: 'draft' }).success).toBe(false);
    const result = { id, status: 'confirmed', confirmedAt: '2026-12-11T13:00:00.000Z', applied: 2, totalDifferenceValue: '-60.00' };
    expect(StockCountResultSchema.safeParse(result).success).toBe(true);
    expect(StockCountResultSchema.safeParse({ ...result, applied: -1 }).success).toBe(false);
  });
});

describe('BRIEF-108 override review contracts (P-1, P-2)', () => {
  const staff = { staffId: '7d2a3c1e-5b6f-4a8d-9e0c-1f2b3c4d5e6f', displayName: 'ต้น' };
  const row = {
    id: '0b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e',
    inventoryItemId: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
    itemName: 'Jameson',
    unit: 'ml',
    containerName: 'ขวด',
    containerSize: '700.000',
    menuItemId: '2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a',
    staff,
    createdAt: '2026-12-12T11:05:00.000Z',
    systemQty: '0.000',
    claimedQty: '100.000',
    status: 'unmet',
    unmetQty: '30.000',
    unmetValue: '45.00',
    resolvedByType: 'container_open',
    resolvedAt: '2026-12-12T21:05:00.000Z',
    clearedAt: null,
    checkedBy: null,
    checkedAt: null,
    checkNote: null,
  };

  it('accepts a row and an open claim with every resolution field null', () => {
    const open = { ...row, claimedQty: null, status: 'open', unmetQty: null, unmetValue: null, resolvedByType: null, resolvedAt: null };
    expect(StockOverrideRowListSchema.parse({ items: [row, open] }).items).toHaveLength(2);
  });

  it('refuses a negative unmet value and an unknown resolver', () => {
    expect(StockOverrideRowListSchema.safeParse({ items: [{ ...row, unmetValue: '-1.00' }] }).success).toBe(false);
    expect(StockOverrideRowListSchema.safeParse({ items: [{ ...row, resolvedByType: 'adjustment' }] }).success).toBe(false);
  });

  it('filters by one status only', () => {
    expect(StockOverrideQuerySchema.parse({ status: 'unmet' })).toEqual({ status: 'unmet' });
    expect(StockOverrideQuerySchema.parse({})).toEqual({});
    expect(StockOverrideQuerySchema.safeParse({ status: 'checked' }).success).toBe(false);
  });

  it('trims the check note, allows none, refuses over 500 characters', () => {
    expect(CheckStockOverrideSchema.parse({ note: '  ถังรั่ว ' })).toEqual({ note: 'ถังรั่ว' });
    expect(CheckStockOverrideSchema.parse({})).toEqual({});
    expect(CheckStockOverrideSchema.safeParse({ note: 'ก'.repeat(501) }).success).toBe(false);
  });
});
