import type { InvCategory, InventoryUnit, PurchaseOrderStatus } from '@bar/contracts';

export interface ISupplier {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  lineId: string | null;
  creditDays: number;
  note: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISupplierFields {
  name: string;
  contactName: string | null;
  phone: string | null;
  lineId: string | null;
  creditDays: number;
  note: string | null;
}

export interface IPoItemInfo {
  id: string;
  name: string;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
  category: InvCategory;
  isActive: boolean;
}

export interface IPurchaseOrderLineRecord {
  id: string;
  poId: string;
  lineNo: number;
  inventoryItemId: string;
  qtyPurchaseUnits: string;
  expectedUnitCost: string | null;
}

export interface IPurchaseOrderRecord {
  id: string;
  poNo: string;
  supplierId: string;
  status: PurchaseOrderStatus;
  sentAt: Date | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPurchaseOrderLineInput {
  inventoryItemId: string;
  qtyPurchaseUnits: string;
  expectedUnitCost: string | null;
}

export interface IPurchaseOrderSaveFields {
  supplierId: string;
  note: string | null;
  lines: readonly IPurchaseOrderLineInput[];
}

export interface IPurchaseOrderWithLines {
  order: IPurchaseOrderRecord;
  lines: IPurchaseOrderLineRecord[];
}

export interface IPurchaseOrderStatusCounts {
  all: number;
  draft: number;
  sent: number;
  received: number;
  closed_short: number;
  cancelled: number;
}

export interface IPurchaseOrderPage {
  rows: IPurchaseOrderRecord[];
  hasMore: boolean;
}

export interface IPoMessageContext {
  venueName: string;
  senderDisplayName: string;
}
