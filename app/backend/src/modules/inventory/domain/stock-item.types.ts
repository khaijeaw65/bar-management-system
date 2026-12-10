import type { InvCategory, InventoryUnit, StockStatus } from '@bar/contracts';

/** The edit form of a stock item. Quantities are decimal strings in the item's base unit. */
export interface IStockItemFields {
  name: string;
  category: InvCategory;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
  lowStockThreshold: string | null;
  auto86Enabled: boolean;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
}

/** Opening stock on create (P-1): only when quantity > 0, always with its cost per base unit. */
export interface IStockOpening {
  quantity: string;
  unitCost: string;
}

export interface IOpeningTransaction {
  inventoryItemId: string;
  quantity: string;
  unitCost: string;
  actorId: string | null;
}

export interface IStockItem extends IStockItemFields {
  id: string;
  quantityOnHand: string;
  averageCost: string | null;
  isActive: boolean;
  status: StockStatus | null;
  createdAt: Date;
  updatedAt: Date;
}

/** What P-7 needs to decide a status. */
export interface IStockLevel {
  category: InvCategory;
  quantityOnHand: string;
  lowStockThreshold: string | null;
}
