import type { IReceiptInsertInput, IReceiptView } from '../receipt.types.js';

export abstract class IReceiptRepository {
  public abstract findByClientKey(clientKey: string): Promise<IReceiptView | null>;
  public abstract insert(input: IReceiptInsertInput): Promise<void>;
  public abstract findById(id: string): Promise<IReceiptView | null>;
}
