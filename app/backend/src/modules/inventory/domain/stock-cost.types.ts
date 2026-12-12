export type LineBucket = 'sold' | 'comp' | 'waste' | 'returned';

/** Business dates, both inclusive. `linesBefore` cuts order lines only, never stock-check rows (P-6). */
export interface ICostRange {
  from: string;
  to: string;
  linesBefore?: Date;
}

/**
 * One SQL row per bucket (`menuItemId` null = the bucket total) and per menu item inside it.
 * The database rounds each to 2 decimals, so no total is a sum of rounded parts.
 */
export interface ILineCostRow {
  bucket: LineBucket;
  menuItemId: string | null;
  cost: string;
  lines: number;
  quantity: number;
  linesWithoutCost: number;
}

export interface IBucketCost {
  cost: string;
  lines: number;
}

export interface ISoldMenuItemCost {
  menuItemId: string;
  cost: string;
  quantity: number;
}

export interface ICostByBucket {
  sold: IBucketCost;
  comp: IBucketCost;
  waste: IBucketCost;
  returned: { lines: number };
  loss: string;
  linesWithoutCost: number;
  soldByMenuItem: ISoldMenuItemCost[];
}
