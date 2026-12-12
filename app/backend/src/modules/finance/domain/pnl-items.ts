import type { PnlItem } from '@bar/contracts';
import { fromSatang, toSatang } from '../../../common/money.js';
import type { ISoldMenuItemCost } from '../../inventory/domain/stock-cost.types.js';
import type { IItemSale } from './pnl.types.js';

/** Margin per menu item (PS7): best profit first, items with no recipe (no cost) last, then by name. */
export function pnlItems(sales: IItemSale[], costs: ISoldMenuItemCost[]): PnlItem[] {
  const costByItem = new Map(costs.map((cost) => [cost.menuItemId, cost]));
  return sales.map((sale) => toItem(sale, costByItem.get(sale.menuItemId))).sort(byProfitThenName);
}

function toItem(sale: IItemSale, sold: ISoldMenuItemCost | undefined): PnlItem {
  const item = { menuItemId: sale.menuItemId, name: sale.name, quantity: sale.quantity, revenue: sale.revenue };
  // No cost row: no recipe, or the line was placed between the two reads.
  if (!sale.hasRecipe || !sold) {
    return { ...item, cost: null, profit: null, marginPct: null, costPerUnit: null, hasRecipe: sale.hasRecipe };
  }
  const revenue = toSatang(sale.revenue);
  const profit = revenue - toSatang(sold.cost);
  return {
    ...item,
    cost: sold.cost,
    profit: fromSatang(profit),
    // Rounded to a tenth first, so a margin that rounds to zero is never printed as "-0.0".
    marginPct: revenue === 0 ? null : (Math.round((profit * 1000) / revenue) / 10).toFixed(1),
    costPerUnit: fromSatang(Math.round(toSatang(sold.cost) / sold.quantity)),
    hasRecipe: true,
  };
}

function byProfitThenName(left: PnlItem, right: PnlItem): number {
  return rank(right) - rank(left) || left.name.localeCompare(right.name, 'th');
}

function rank(item: PnlItem): number {
  return item.profit === null ? Number.MIN_SAFE_INTEGER : toSatang(item.profit);
}
