import type { PurchaseOrderListQuery } from '@bar/contracts';
import type {
  IPurchaseOrderLineRecord,
  IPurchaseOrderPage,
  IPurchaseOrderStatusCounts,
} from '../purchasing.types.js';

export abstract class IPurchaseOrderQuery {
  public abstract listPage(query: PurchaseOrderListQuery): Promise<IPurchaseOrderPage>;
  public abstract findLinesByPoIds(poIds: readonly string[]): Promise<IPurchaseOrderLineRecord[]>;
  public abstract countByStatus(): Promise<IPurchaseOrderStatusCounts>;
}
