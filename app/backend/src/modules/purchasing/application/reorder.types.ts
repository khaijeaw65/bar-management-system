import type { InvCategory, InventoryUnit, PurchaseOrderLineInput, ReorderReason } from '@bar/contracts';
import type { IPurchaseOrderView } from './purchase-order.types.js';

export interface IReorderRequestView {
  requestedAt: Date;
  requestedByName: string | null;
  note: string | null;
}

export interface IReorderItemView {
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
  reason: ReorderReason;
  request: IReorderRequestView | null;
  suggestedQty: string;
}

export interface IReorderListView {
  items: IReorderItemView[];
}

export interface IDefaultSupplierView {
  inventoryItemId: string;
  defaultSupplierId: string;
}

export interface IReorderPosResultView {
  orders: IPurchaseOrderView[];
  unassigned: string[];
  alreadyOrdered: string[];
}

export interface ISupplierLineGroup {
  supplierId: string;
  supplierName: string;
  lines: PurchaseOrderLineInput[];
}

export interface IClassifiedReorderLines {
  groups: ISupplierLineGroup[];
  unassigned: string[];
  alreadyOrdered: string[];
}
