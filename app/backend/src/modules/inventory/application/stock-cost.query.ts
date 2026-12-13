import { Injectable } from '@nestjs/common';
import { IStockCostRepository } from '../domain/ports/stock-cost.repository.port.js';
import type {
  IBucketCost,
  ICostByBucket,
  ILineCostRow,
  ISoldMenuItemCost,
  LineBucket,
} from '../domain/stock-cost.types.js';

/** Exported to the P&L: what every order line and stock check of a period cost, at the frozen cost. */
@Injectable()
export class StockCostQuery {
  public constructor(private readonly stockCostRepository: IStockCostRepository) {}

  // Positional (from, to, linesBefore?) is the signature Field fixed for this port (BRIEF-131 P-6).
  public async costByBucket(from: string, to: string, linesBefore?: Date): Promise<ICostByBucket> {
    const range = { from, to, linesBefore };
    const [rows, loss] = await Promise.all([
      this.stockCostRepository.lineCosts(range),
      this.stockCostRepository.lossCost(range),
    ]);
    return this.toCostByBucket(rows, loss);
  }

  private toCostByBucket(rows: ILineCostRow[], loss: string): ICostByBucket {
    const totals = rows.filter((row) => row.menuItemId === null);
    return {
      sold: this.bucketOf(totals, 'sold'),
      comp: this.bucketOf(totals, 'comp'),
      waste: this.bucketOf(totals, 'waste'),
      returned: { lines: this.bucketOf(totals, 'returned').lines },
      loss,
      linesWithoutCost: totals.reduce((sum, row) => sum + row.linesWithoutCost, 0),
      soldByMenuItem: this.soldByMenuItem(rows),
    };
  }

  private bucketOf(totals: ILineCostRow[], bucket: LineBucket): IBucketCost {
    const row = totals.find((total) => total.bucket === bucket);
    if (!row) return { cost: '0.00', lines: 0 };
    return { cost: row.cost, lines: row.lines };
  }

  private soldByMenuItem(rows: ILineCostRow[]): ISoldMenuItemCost[] {
    return rows.flatMap((row) => {
      if (row.bucket !== 'sold' || row.menuItemId === null) return [];
      return [{ menuItemId: row.menuItemId, cost: row.cost, quantity: row.quantity }];
    });
  }
}
