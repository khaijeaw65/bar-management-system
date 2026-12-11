import type {
  CreateReceipt,
  MarkReceiptPaid,
  PurchaseOrderStatus,
  ReceiptPaymentMethod,
  ReceiptSource,
} from '@bar/contracts';
import type { IStockReceiveLine, StockChange } from '../../inventory/domain/stock-ledger.types.js';
import type { IPoItemInfo, IPurchaseOrderLineRecord, IPurchaseOrderRecord } from './purchasing.types.js';

export interface IReceiptPoSummary {
  id: string;
  poNo: string;
  status: PurchaseOrderStatus;
}

export interface IReceiptLineRecord {
  id: string;
  receiptId: string;
  lineNo: number;
  inventoryItemId: string | null;
  description: string;
  qtyPurchaseUnits: string | null;
  qtyBaseUnits: string | null;
  lineTotal: string;
  unitCostBase: string | null;
  isExpense: boolean;
  overOrdered: boolean;
}

export interface IReceiptView {
  id: string;
  clientKey: string;
  source: ReceiptSource;
  po: IReceiptPoSummary | null;
  supplierId: string | null;
  supplierName: string | null;
  receivedAt: Date;
  total: string;
  paymentMethod: ReceiptPaymentMethod;
  paid: boolean;
  dueDate: string | null;
  paidAt: Date | null;
  cancelledAt: Date | null;
  photoKey: string | null;
  lines: IReceiptLineRecord[];
  createdAt: Date;
}

export interface ILockedReceipt {
  id: string;
  poId: string | null;
  paid: boolean;
  paidAt: Date | null;
  cancelledAt: Date | null;
}

export interface IReceiptHeaderPage {
  headers: IReceiptView[];
  hasMore: boolean;
}

export interface IReceiptCounts {
  all: number;
  unpaid: number;
  overdue: number;
}

export interface IReceiptListPage {
  items: IReceiptWithPhotoUrl[];
  nextCursor: string | null;
  counts: IReceiptCounts;
}

export interface IMarkReceiptPaidCommand {
  receiptId: string;
  input: MarkReceiptPaid;
}

export interface ICancelReceiptCommand {
  receiptId: string;
  actorId: string;
}

export interface ICancelReceiptResult {
  receipt: IReceiptView;
  change: StockChange;
  replayed: boolean;
  lineCount: number;
}

export interface IReceiptLineInsert {
  inventoryItemId: string | null;
  description: string;
  qtyPurchaseUnits: string | null;
  qtyBaseUnits: string | null;
  lineTotal: string;
  unitCostBase: string | null;
  isExpense: boolean;
  overOrdered: boolean;
}

export interface IReceiptInsertInput {
  id: string;
  clientKey: string;
  source: ReceiptSource;
  poId: string | null;
  supplierId: string | null;
  receivedAt: Date;
  total: string;
  paymentMethod: ReceiptPaymentMethod;
  paid: boolean;
  dueDate: string | null;
  paidAt: Date | null;
  photoKey: string | null;
  lines: readonly IReceiptLineInsert[];
}

export interface IAttachedReceiptPhoto {
  key: string;
  tmpKey: string;
}

export interface ICreateReceiptCommand {
  input: CreateReceipt;
  actorId: string;
}

export interface IRecordReceiptCommand {
  id: string;
  input: CreateReceipt;
  actorId: string;
  photoKey: string | null;
}

export interface IRecordReceiptResult {
  receipt: IReceiptView;
  replayed: boolean;
  change: StockChange;
}

export interface IReceiptWithPhotoUrl {
  receipt: IReceiptView;
  photoUrl: string | null;
}

export interface IReceiptValidatedTarget {
  po: IPurchaseOrderRecord | null;
  poLinesByItemId: ReadonlyMap<string, IPurchaseOrderLineRecord>;
  supplierId: string | null;
  itemsById: ReadonlyMap<string, IPoItemInfo>;
}

export interface IComputedReceiptLines {
  insertLines: IReceiptLineInsert[];
  stockLines: IStockReceiveLine[];
  total: string;
}
