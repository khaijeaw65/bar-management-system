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

/** Returned out of update / archive transactions so after-commit sink runs only when tracked-ness flipped at <= 0 (P-16). */
export interface IStockItemEditOutcome {
  item: IStockItem;
  notifyAvailability: boolean;
}

/** P-3: how much of the container that is open now has been sold (base units, 3 decimals). */
export interface ISinceOpen {
  used: string;
  size: string;
}

/** A listed item with its open container; null = never opened, category C or no container. */
export interface IStockListItem extends IStockItem {
  sinceOpen: ISinceOpen | null;
}

/** P-2: the list as one caller may read it — cost only with inventory:manage. */
export interface IStockList {
  items: IStockListItem[];
  showCost: boolean;
}
