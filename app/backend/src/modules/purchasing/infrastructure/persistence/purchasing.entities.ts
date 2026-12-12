import { PurchaseOrderLineEntity } from './purchase-order-line.entity.js';
import { PurchaseOrderEntity } from './purchase-order.entity.js';
import { StockReceiptLineEntity } from './stock-receipt-line.entity.js';
import { StockReceiptEntity } from './stock-receipt.entity.js';
import { SupplierEntity } from './supplier.entity.js';

export const purchasingEntities = [
  SupplierEntity,
  PurchaseOrderEntity,
  PurchaseOrderLineEntity,
  StockReceiptEntity,
  StockReceiptLineEntity,
];
