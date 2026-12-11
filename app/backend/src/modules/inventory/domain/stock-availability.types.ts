import type { BlockedIngredient, StockOverride } from '@bar/contracts';
import type { StockChange } from './stock-ledger.types.js';

export type { BlockedIngredient };

/** Callers pass variant + menu item pairs so InventoryModule never reads menu tables (P-1). */
export interface VariantMenuPair {
  variantId: string;
  menuItemId: string;
}

/**
 * Registered by OrderModule's StockEventsPublisher on module init (BRIEF-090 P-1, P-16; BRIEF-094 P-11).
 * Inventory calls it only after its transaction committed; the publisher never throws.
 */
export interface StockChangeSink {
  itemChanged(inventoryItemId: string): Promise<void> | void;
  stockChanged(change: StockChange): Promise<void> | void;
}

/** BRIEF-094 P-3: how an open resolves the item's open overrides. */
export interface OverrideResolution {
  inventoryItemId: string;
  openId: string;
  /** null → met; else unmet with unmet_qty = min(claimed_qty ?? missing, missing). */
  unmetMissing: string | null;
}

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
