import type { InvCategory } from '@bar/contracts';
import type { LedgerTxType } from '../stock-ledger.types.js';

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

/** A ledger row to write (BRIEF-094 P-11). Order paths pass 'order_item' / the line id and null reason / notes. */
export interface ILedgerEntry {
  inventoryItemId: string;
  txType: LedgerTxType;
  deltaQuantity: string;
  unitCostSnapshot: string | null;
  reason: string | null;
  notes: string | null;
  referenceType: string;
  referenceId: string;
  createdBy: string | null;
}

/** A row already in the ledger, as an answer needs it: same item, amount, snapshot and reference (P-4). */
export interface ILedgerRow {
  id: string;
  inventoryItemId: string;
  deltaQuantity: string;
  unitCostSnapshot: string | null;
}

/** A line's `usage` row as written at order time (delta < 0). */
export interface IUsageRow {
  inventoryItemId: string;
  orderItemId: string;
  deltaQuantity: string;
  unitCostSnapshot: string | null;
}

/** Stock ledger (BRIEF-087, BRIEF-094). Every method runs inside the caller's transaction. */
export abstract class IStockLedgerRepository {
  /** Recipe lines of these variants — unlocked; which lines count is decided from the locked items (P-5). */
  public abstract recipeUsesFor(variantIds: string[]): Promise<IRecipeUse[]>;
  /** `FOR UPDATE` in id order (P-9). */
  public abstract lockItems(itemIds: string[]): Promise<ILedgerItem[]>;
  /** One find, one save of the already-locked rows; a missing row throws (NEST-51). */
  public abstract saveOnHand(updates: Array<{ id: string; quantityOnHand: string }>): Promise<void>;
  /** One find, one save of updated average_cost on already-locked rows; a missing row throws (NEST-51, BRIEF-098 P-4). */
  public abstract saveAverageCost(updates: Array<{ id: string; averageCost: string }>): Promise<void>;
  /** created_at = statement_timestamp() for every row, so the open interval boundary is exact (BRIEF-094 P-2). */
  public abstract insertEntries(entries: ILedgerEntry[]): Promise<void>;
  /** The negative `loss` row an open wrote, if any (BRIEF-094 P-4). */
  public abstract findOpenLoss(openId: string): Promise<ILedgerRow | null>;
  /** The `adjustment` row written for this clientKey (reference 'manual'), if any (BRIEF-094 P-8 backstop). */
  public abstract findManualAdjustment(clientKey: string): Promise<ILedgerRow | null>;
  public abstract usageRowsFor(orderItemIds: string[]): Promise<IUsageRow[]>;
  /** Lines that already have a `cancel` or `waste` row — never given back twice (P-7). */
  public abstract answeredLineIds(orderItemIds: string[]): Promise<Set<string>>;
  /** Original positive purchase ledger rows written for a stock receipt (BRIEF-104 P-3). */
  public abstract purchaseRowsFor(receiptId: string): Promise<ILedgerRow[]>;
}
