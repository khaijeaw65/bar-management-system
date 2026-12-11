import type { InventoryUnit, StockOverrideStatus } from '@bar/contracts';

/** BRIEF-108 P-1: one "ยังมีของ" claim with its item, resolution time and unmet value. */
export interface IOverrideReviewRow {
  id: string;
  inventoryItemId: string;
  itemName: string;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
  menuItemId: string;
  staffId: string;
  createdAt: Date;
  systemQty: string;
  claimedQty: string | null;
  status: StockOverrideStatus;
  unmetQty: string | null;
  unmetValue: string | null;
  resolvedByType: 'container_open' | 'count' | null;
  resolvedAt: Date | null;
  clearedAt: Date | null;
  checkedBy: string | null;
  checkedAt: Date | null;
  checkNote: string | null;
}

/** P-2: who checked the claim and the trimmed note (null when blank). */
export interface IOverrideCheckInput {
  overrideId: string;
  staffId: string;
  note: string | null;
}

/** stock_override review (BRIEF-108). Every method joins the caller's transaction. */
export abstract class IStockOverrideReviewRepository {
  /** Newest first (created_at desc, id desc), at most 200; null = every status. */
  public abstract list(status: StockOverrideStatus | null): Promise<IOverrideReviewRow[]>;
  public abstract findRow(id: string): Promise<IOverrideReviewRow | null>;
  /** `FOR UPDATE`; null when the id is unknown. */
  public abstract lockCheckedAt(id: string): Promise<{ checkedAt: Date | null } | null>;
  /** checked_by, checked_at = now(), check_note — through save(). */
  public abstract markChecked(input: IOverrideCheckInput): Promise<void>;
}
