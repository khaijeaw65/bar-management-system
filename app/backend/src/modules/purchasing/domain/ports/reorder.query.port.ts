import type { InvCategory, InventoryUnit } from '@bar/contracts';

export interface IReorderRequestRow {
  requestedAt: Date;
  requestedByName: string | null;
  note: string | null;
}

export interface IReorderCandidate {
  inventoryItemId: string;
  name: string;
  category: InvCategory;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
  quantityOnHand: string;
  lowStockThreshold: string | null;
  averageCost: string | null;
  defaultSupplierId: string | null;
  defaultSupplierName: string | null;
  defaultSupplierActive: boolean;
  request: IReorderRequestRow | null;
}

export interface IReorderLineState {
  inventoryItemId: string;
  isActive: boolean;
  defaultSupplierId: string | null;
  defaultSupplierName: string | null;
  defaultSupplierActive: boolean;
  hasOpenPo: boolean;
}

export abstract class IReorderQuery {
  public abstract list(): Promise<IReorderCandidate[]>;
  public abstract lockReorderPo(): Promise<void>;
  public abstract readLineStates(itemIds: readonly string[]): Promise<IReorderLineState[]>;
}
