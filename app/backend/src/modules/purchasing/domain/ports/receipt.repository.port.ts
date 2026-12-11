import type { ILockedReceipt, IReceiptInsertInput, IReceiptView } from '../receipt.types.js';

export abstract class IReceiptRepository {
  public abstract findByClientKey(clientKey: string): Promise<IReceiptView | null>;
  public abstract insert(input: IReceiptInsertInput): Promise<void>;
  public abstract findById(id: string): Promise<IReceiptView | null>;
  public abstract lockById(id: string): Promise<ILockedReceipt | null>;
  public abstract savePaid(id: string, paidAt: Date): Promise<void>;
  public abstract saveCancelled(id: string, cancelledAt: Date, cancelledBy: string): Promise<void>;
  public abstract hasLaterActiveFor(receiptId: string, itemIds: readonly string[]): Promise<boolean>;
}
