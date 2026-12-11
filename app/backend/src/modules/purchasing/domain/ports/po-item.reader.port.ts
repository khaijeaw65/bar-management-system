import type { IPoItemInfo } from '../purchasing.types.js';

export abstract class IPoItemReader {
  public abstract findByIds(ids: readonly string[]): Promise<IPoItemInfo[]>;
}
