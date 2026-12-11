import type { BlockedIngredient, StockOverride } from '@bar/contracts';

export type { BlockedIngredient };

/** Callers pass variant + menu item pairs so InventoryModule never reads menu tables (P-1). */
export interface VariantMenuPair {
  variantId: string;
  menuItemId: string;
}

/** Registered by OrderModule's StockEventsPublisher on module init (P-1, P-16). */
export type StockChangeSink = (inventoryItemId: string) => Promise<void> | void;

export interface CreateOverrideCommand {
  menuItemId: string;
  pairs: readonly VariantMenuPair[];
  staffId: string;
  claimedQty?: string | undefined;
}

export interface CreateOverrideResult {
  overrides: StockOverride[];
  insertedItemIds: string[];
  systemQty: string[];
  claimedQty: string | null;
}
