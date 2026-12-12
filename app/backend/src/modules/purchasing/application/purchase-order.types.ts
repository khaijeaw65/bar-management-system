import type { InventoryUnit, PurchaseOrderStatus } from '@bar/contracts';
import type {
  IPoItemInfo,
  IPurchaseOrderLineRecord,
  IPurchaseOrderRecord,
  IPurchaseOrderStatusCounts,
  ISupplier,
} from '../domain/purchasing.types.js';

export interface IPurchaseOrderLineView {
  id: string;
  inventoryItemId: string;
  itemName: string;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
  qtyPurchaseUnits: string;
  expectedUnitCost: string | null;
  lineTotal: string | null;
}

export interface IPurchaseOrderView {
  id: string;
  poNo: string;
  supplierId: string;
  supplierName: string;
  status: PurchaseOrderStatus;
  sentAt: Date | null;
  note: string | null;
  lines: IPurchaseOrderLineView[];
  expectedTotal: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPurchaseOrderListView {
  items: IPurchaseOrderView[];
  nextCursor: string | null;
  counts: IPurchaseOrderStatusCounts;
}

export interface ISendPurchaseOrderView {
  order: IPurchaseOrderView;
  message: string;
}

export interface ISentPoOutcome {
  order: IPurchaseOrderView;
  supplier: ISupplier;
  transitioned: boolean;
}

export interface IAssemblePoInput {
  order: IPurchaseOrderRecord;
  lines: readonly IPurchaseOrderLineRecord[];
  supplier: ISupplier;
  itemsById: ReadonlyMap<string, IPoItemInfo>;
}
