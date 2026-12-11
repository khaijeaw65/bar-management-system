/** Thrown inside the order transaction when a locked ingredient blocks one or more lines (P-5). */
export class StockBlockedError extends Error {
  public readonly variantIds: string[];

  public constructor(variantIds: string[]) {
    super(`Stock blocked for variants: ${variantIds.join(', ')}`);
    this.name = 'StockBlockedError';
    this.variantIds = variantIds;
  }
}
