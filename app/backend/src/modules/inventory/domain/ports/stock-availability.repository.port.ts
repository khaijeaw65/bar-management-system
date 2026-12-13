import type { InventoryUnit } from '@bar/contracts';
import type { OverrideResolution, VariantMenuPair } from '../stock-availability.types.js';
import type { IOverrideSettlement, IOverrideToSettle } from '../stock-count.types.js';

export interface IBlockedVariantIngredient {
  variantId: string;
  inventoryItemId: string;
  name: string;
  containerName: string | null;
  containerSize: string | null;
  unit: InventoryUnit;
}

export interface IStockOverrideRecord {
  id: string;
  inventoryItemId: string;
  menuItemId: string;
  systemQty: string;
  claimedQty: string | null;
  createdAt: Date;
}

export interface INewStockOverride {
  inventoryItemId: string;
  menuItemId: string;
  staffId: string;
  systemQty: string;
  claimedQty: string | null;
}

export interface IInventoryMenuPair {
  inventoryItemId: string;
  menuItemId: string;
}

/** Derived availability and stock_override persistence (BRIEF-090 P-4, P-10, P-12; BRIEF-094 P-3, P-4). */
export abstract class IStockAvailabilityRepository {
  public abstract findBlockedIngredients(pairs: readonly VariantMenuPair[]): Promise<IBlockedVariantIngredient[]>;
  public abstract findVariantIdsUsing(inventoryItemIds: readonly string[]): Promise<string[]>;
  /** DR-056 / BRIEF-114 P-1: uncleared claims (cleared_at IS NULL, any menu item) for these ingredients. */
  public abstract findUnclearedOverridesForItems(inventoryItemIds: readonly string[]): Promise<IStockOverrideRecord[]>;
  public abstract findOpenOverridesForPairs(pairs: readonly IInventoryMenuPair[]): Promise<IInventoryMenuPair[]>;
  public abstract insertOverrides(rows: readonly INewStockOverride[]): Promise<void>;
  public abstract clearOpenOverrides(inventoryItemIds: readonly string[]): Promise<void>;
  /** BRIEF-094 P-3 / P-5: the caller holds the item's FOR UPDATE lock. */
  public abstract resolveOpenOverrides(resolution: OverrideResolution): Promise<void>;
  /** BRIEF-094 P-4: overrides resolved by this open go back to status 'open'. */
  public abstract reopenOverridesResolvedBy(openId: string): Promise<void>;
  /** BRIEF-096 P-5: every override of these items with status 'open', whatever cleared_at; caller holds the item locks. */
  public abstract findOpenOverridesOfItems(inventoryItemIds: readonly string[]): Promise<IOverrideToSettle[]>;
  /** BRIEF-096 P-5: one set-based UPDATE; resolved_by = the count, cleared_at untouched. */
  public abstract settleOverridesAtCount(countId: string, settlements: readonly IOverrideSettlement[]): Promise<void>;
}
