import type { ReceiptListQuery } from '@bar/contracts';
import type { IReceiptCounts, IReceiptHeaderPage, IReceiptLineRecord } from '../receipt.types.js';

export abstract class IReceiptQuery {
  public abstract listPage(query: ReceiptListQuery): Promise<IReceiptHeaderPage>;
  public abstract findLinesByReceiptIds(receiptIds: readonly string[]): Promise<IReceiptLineRecord[]>;
  public abstract counts(): Promise<IReceiptCounts>;
}
