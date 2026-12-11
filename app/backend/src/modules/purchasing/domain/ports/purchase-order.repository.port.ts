import type { PurchaseOrderStatus } from '@bar/contracts';
import type {
  IPurchaseOrderLineRecord,
  IPurchaseOrderRecord,
  IPurchaseOrderSaveFields,
  IPurchaseOrderWithLines,
} from '../purchasing.types.js';

export abstract class IPurchaseOrderRepository {
  public abstract nextPoNumber(): Promise<string>;
  public abstract insert(poNo: string, input: IPurchaseOrderSaveFields): Promise<IPurchaseOrderWithLines>;
  public abstract lockById(id: string): Promise<IPurchaseOrderRecord | null>;
  public abstract findLines(poId: string): Promise<IPurchaseOrderLineRecord[]>;
  public abstract replaceAndSave(id: string, input: IPurchaseOrderSaveFields): Promise<IPurchaseOrderWithLines>;
  public abstract saveStatus(
    id: string,
    status: PurchaseOrderStatus,
    sentAt: Date | null,
  ): Promise<IPurchaseOrderRecord>;
}
