import type { InventoryUnit } from '@bar/contracts';
import type { VariantMenuPair } from '../stock-availability.types.js';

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

/** Derived availability and stock_override persistence (BRIEF-090 P-4, P-10, P-12). */
export abstract class IStockAvailabilityRepository {
  public abstract findBlockedIngredients(pairs: readonly VariantMenuPair[]): Promise<IBlockedVariantIngredient[]>;
  public abstract findVariantIdsUsing(inventoryItemIds: readonly string[]): Promise<string[]>;
  public abstract findOpenOverridesForMenuItem(menuItemId: string): Promise<IStockOverrideRecord[]>;
  public abstract findOpenOverridesForPairs(pairs: readonly IInventoryMenuPair[]): Promise<IInventoryMenuPair[]>;
  public abstract insertOverrides(rows: readonly INewStockOverride[]): Promise<void>;
  public abstract clearOpenOverrides(inventoryItemIds: readonly string[]): Promise<void>;
}
