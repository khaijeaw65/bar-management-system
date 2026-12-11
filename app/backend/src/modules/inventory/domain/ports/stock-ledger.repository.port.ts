import type { InvCategory } from '@bar/contracts';

export interface IRecipeUse {
  variantId: string;
  inventoryItemId: string;
  /** Per one unit of the variant, base unit, decimal string. */
  quantity: string;
}

export interface ILedgerItem {
  id: string;
  name: string;
  category: InvCategory;
  isActive: boolean;
  auto86Enabled: boolean;
  quantityOnHand: string;
  lowStockThreshold: string | null;
  averageCost: string | null;
}

/** An `order_item` ledger row to write: reason and notes are always null (P-7, P-10). */
export interface ILedgerEntry {
  inventoryItemId: string;
  txType: 'usage' | 'cancel' | 'waste';
  deltaQuantity: string;
  unitCostSnapshot: string | null;
  orderItemId: string;
  createdBy: string | null;
}

/** A line's `usage` row as written at order time (delta < 0). */
export interface IUsageRow {
  inventoryItemId: string;
  orderItemId: string;
  deltaQuantity: string;
  unitCostSnapshot: string | null;
}

/** Stock ledger for orders (BRIEF-087). Every method runs inside the caller's transaction. */
export abstract class IStockLedgerRepository {
  /** Recipe lines of these variants — unlocked; which lines count is decided from the locked items (P-5). */
  public abstract recipeUsesFor(variantIds: string[]): Promise<IRecipeUse[]>;
  /** `FOR UPDATE` in id order (P-9). */
  public abstract lockItems(itemIds: string[]): Promise<ILedgerItem[]>;
  /** One find, one save of the already-locked rows; a missing row throws (NEST-51). */
  public abstract saveOnHand(updates: Array<{ id: string; quantityOnHand: string }>): Promise<void>;
  public abstract insertEntries(entries: ILedgerEntry[]): Promise<void>;
  public abstract usageRowsFor(orderItemIds: string[]): Promise<IUsageRow[]>;
  /** Lines that already have a `cancel` or `waste` row — never given back twice (P-7). */
  public abstract answeredLineIds(orderItemIds: string[]): Promise<Set<string>>;
}
