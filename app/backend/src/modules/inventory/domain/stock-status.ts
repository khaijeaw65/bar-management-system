import type { StockStatus } from '@bar/contracts';
import type { IStockLevel } from './stock-item.types.js';

/** P-7: category C is untracked → null · qty ≤ 0 → out · qty ≤ threshold → low · else ok. */
export function stockStatusOf(level: IStockLevel): StockStatus | null {
  if (level.category === 'C') return null;
  const quantity = Number(level.quantityOnHand);
  if (quantity <= 0) return 'out';
  if (level.lowStockThreshold !== null && quantity <= Number(level.lowStockThreshold)) return 'low';
  return 'ok';
}
