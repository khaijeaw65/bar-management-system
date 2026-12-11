import { MenuAvailabilityChangedPayloadSchema } from '../events/menu.js';
import { ApiErrorDataSchema } from './api-error.js';
import { BlockedIngredientSchema, MenuItemVariantSchema, UnavailableReasonSchema } from './menu.js';

const ITEM_ID = '11111111-1111-4111-8111-111111111111';
const VARIANT_ID = '22222222-2222-4222-8222-222222222222';
const INGREDIENT_ID = '33333333-3333-4333-8333-333333333333';

describe('UnavailableReasonSchema & BlockedIngredientSchema (BRIEF-090 P-3, P-9)', () => {
  it('accepts out_of_stock in UnavailableReasonSchema and ApiErrorDataSchema', () => {
    expect(UnavailableReasonSchema.parse('out_of_stock')).toBe('out_of_stock');
    expect(
      ApiErrorDataSchema.parse({ details: [{ variantId: VARIANT_ID, reason: 'out_of_stock' }] }),
    ).toEqual({ details: [{ variantId: VARIANT_ID, reason: 'out_of_stock' }] });
  });

  it('validates BlockedIngredientSchema and optional variant blockedBy', () => {
    const blocked = {
      inventoryItemId: INGREDIENT_ID,
      name: 'Jameson',
      containerName: 'ขวด',
      containerSize: '700.000',
      unit: 'ml' as const,
    };
    expect(BlockedIngredientSchema.parse(blocked)).toEqual(blocked);
    expect(
      BlockedIngredientSchema.parse({ ...blocked, containerName: null, containerSize: null }),
    ).toEqual({ ...blocked, containerName: null, containerSize: null });

    const baseVariant = {
      id: VARIANT_ID,
      name: 'ปกติ',
      price: '120.00',
      isAvailable: true,
      modifierGroups: [],
    };
    expect(MenuItemVariantSchema.parse(baseVariant).blockedBy).toBeUndefined();
    expect(MenuItemVariantSchema.parse({ ...baseVariant, blockedBy: [blocked] }).blockedBy).toEqual([blocked]);
  });

  it('requires nullable reason on MenuAvailabilityChangedPayloadSchema', () => {
    const base = {
      menuItemId: ITEM_ID,
      name: 'ช้างดราฟต์',
      isAvailable: false,
      autoVoided: [],
      notVoided: [],
    };
    expect(MenuAvailabilityChangedPayloadSchema.safeParse(base).success).toBe(false);
    expect(MenuAvailabilityChangedPayloadSchema.parse({ ...base, reason: 'out_of_stock' }).reason).toBe('out_of_stock');
    expect(MenuAvailabilityChangedPayloadSchema.parse({ ...base, isAvailable: true, reason: null }).reason).toBeNull();
  });
});
