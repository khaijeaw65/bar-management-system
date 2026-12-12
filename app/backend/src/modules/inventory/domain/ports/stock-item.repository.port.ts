import type { InventoryItemListQuery } from '@bar/contracts';
import type { IOpeningTransaction, ISinceOpen, IStockItem, IStockItemFields, IStockOpening } from '../stock-item.types.js';

/**
 * Stock items (BRIEF-085). Every write returns the row as re-read, so quantities carry the DB scale
 * and updatedAt is the trigger's value. A name clash on the active-name index throws StockItemNameTakenError.
 */
export abstract class IStockItemRepository {
  public abstract insert(fields: IStockItemFields, opening: IStockOpening | null): Promise<IStockItem>;
  public abstract insertOpeningTransaction(input: IOpeningTransaction): Promise<void>;
  /** Row-locked until the transaction ends, so the checks that follow stay true until the write. */
  public abstract lockById(id: string): Promise<IStockItem | null>;
  public abstract update(id: string, fields: IStockItemFields): Promise<IStockItem>;
  public abstract archive(id: string): Promise<IStockItem>;
  public abstract saveDefaultSupplier(id: string, supplierId: string): Promise<void>;
  public abstract isUsedInRecipe(id: string): Promise<boolean>;
  /** Active items only, ordered by name, at most 500. */
  public abstract list(query: InventoryItemListQuery): Promise<IStockItem[]>;
  /** P-3: the open container of each listed item that has one; items without (never opened, C, no container) are absent. */
  public abstract sinceOpenFor(itemIds: string[]): Promise<Map<string, ISinceOpen>>;
}
