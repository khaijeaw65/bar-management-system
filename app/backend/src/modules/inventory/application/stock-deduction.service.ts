import { Injectable, Logger } from '@nestjs/common';
import {
  IStockLedgerRepository,
  type ILedgerEntry,
  type ILedgerItem,
  type IRecipeUse,
  type IUsageRow,
} from '../domain/ports/stock-ledger.repository.port.js';
import type { PlacedLine, ReturnMode, StockDeduction } from '../domain/stock-ledger.types.js';
import { fromThousandths, toThousandths } from '../domain/stock-quantity.js';

/**
 * Orders take stock; voids give it back or record waste (BRIEF-087). Every method except logDeducted runs inside
 * the caller's order transaction, so a failure here rolls the order back with it (I-2).
 */
@Injectable()
export class StockDeductionService {
  private readonly logger = new Logger(StockDeductionService.name);

  public constructor(private readonly ledgerRepository: IStockLedgerRepository) {}

  // P-5 … P-9: one usage row per line and tracked item; per-item totals summed, then one save.
  public async deductForOrder(orderId: string, lines: PlacedLine[], actorId: string | null): Promise<StockDeduction> {
    const uses = await this.ledgerRepository.recipeUsesFor(this.uniqueSorted(lines.map((line) => line.variantId)));
    const tracked = await this.lockTracked(uses.map((use) => use.inventoryItemId));
    const entries = this.buildUsageEntries(lines, uses, tracked, actorId);
    return await this.applyDeduction(orderId, entries, tracked);
  }

  // P-7: amounts come from the line's own usage rows, never from the current recipe.
  public async returnForVoidedLines(orderItemIds: string[], mode: ReturnMode, actorId: string | null): Promise<void> {
    const usages = await this.unansweredUsages(orderItemIds);
    const entries = this.buildReturnEntries(usages, mode, actorId);
    await this.writeReturn(entries, mode);
  }

  // P-10: called after the order transaction commits, so a rolled-back order logs nothing. No guest data.
  public logDeducted(deduction: StockDeduction): void {
    this.logWhenMoved(deduction);
  }

  private logWhenMoved(deduction: StockDeduction): void {
    if (deduction.deltas.length === 0) return;
    this.logger.log(`stock.deducted ${JSON.stringify(this.buildDeductedLog(deduction))}`);
  }

  private buildDeductedLog(deduction: StockDeduction): { orderId: string; itemIds: string[]; deltas: string[] } {
    return {
      orderId: deduction.orderId,
      itemIds: deduction.deltas.map((delta) => delta.itemId),
      deltas: deduction.deltas.map((delta) => delta.delta),
    };
  }

  // P-5: only category A/B items that are still active take stock, judged from the locked rows.
  private async lockTracked(itemIds: string[]): Promise<Map<string, ILedgerItem>> {
    const items = await this.lockAll(itemIds);
    return new Map([...items].filter(([, item]) => item.category !== 'C' && item.isActive));
  }

  private async lockAll(itemIds: string[]): Promise<Map<string, ILedgerItem>> {
    const ids = this.uniqueSorted(itemIds);
    if (ids.length === 0) return new Map();
    const items = await this.ledgerRepository.lockItems(ids);
    return new Map(items.map((item) => [item.id, item]));
  }

  private buildUsageEntries(
    lines: PlacedLine[],
    uses: IRecipeUse[],
    tracked: Map<string, ILedgerItem>,
    actorId: string | null,
  ): ILedgerEntry[] {
    return lines.flatMap((line) =>
      uses
        .filter((use) => use.variantId === line.variantId && tracked.has(use.inventoryItemId))
        .map((use) => ({
          inventoryItemId: use.inventoryItemId,
          txType: 'usage' as const,
          deltaQuantity: fromThousandths(-toThousandths(use.quantity) * line.quantity),
          unitCostSnapshot: this.itemOf(tracked, use.inventoryItemId).averageCost,
          orderItemId: line.orderItemId,
          createdBy: actorId,
        })),
    );
  }

  private async unansweredUsages(orderItemIds: string[]): Promise<IUsageRow[]> {
    if (orderItemIds.length === 0) return [];
    const usages = await this.ledgerRepository.usageRowsFor(orderItemIds);
    if (usages.length === 0) return [];
    const answered = await this.ledgerRepository.answeredLineIds(orderItemIds);
    return usages.filter((usage) => !answered.has(usage.orderItemId));
  }

  // cancel: + the amount · waste: a usage row with + the amount and a waste row with − it (stock unchanged).
  private buildReturnEntries(usages: IUsageRow[], mode: ReturnMode, actorId: string | null): ILedgerEntry[] {
    return usages.flatMap((usage) => {
      const answer = (txType: ILedgerEntry['txType'], deltaQuantity: string): ILedgerEntry => ({
        inventoryItemId: usage.inventoryItemId,
        txType,
        deltaQuantity,
        unitCostSnapshot: usage.unitCostSnapshot,
        orderItemId: usage.orderItemId,
        createdBy: actorId,
      });
      const amount = fromThousandths(-toThousandths(usage.deltaQuantity));
      if (mode === 'cancel') return [answer('cancel', amount)];
      return [answer('usage', amount), answer('waste', usage.deltaQuantity)];
    });
  }

  // waste leaves quantity_on_hand alone, so it takes no item lock; cancel locks (P-9), then raises it.
  private async writeReturn(entries: ILedgerEntry[], mode: ReturnMode): Promise<void> {
    if (entries.length === 0) return;
    if (mode === 'waste') {
      await this.ledgerRepository.insertEntries(entries);
      return;
    }
    const items = await this.lockAll(entries.map((entry) => entry.inventoryItemId));
    await this.applyEntries(entries, items);
  }

  private async applyDeduction(
    orderId: string,
    entries: ILedgerEntry[],
    tracked: Map<string, ILedgerItem>,
  ): Promise<StockDeduction> {
    const deltas = await this.applyEntries(entries, tracked);
    return { orderId, deltas };
  }

  // Writes the rows, then moves quantity_on_hand by each item's summed delta (one save, NEST-51).
  private async applyEntries(
    entries: ILedgerEntry[],
    items: Map<string, ILedgerItem>,
  ): Promise<StockDeduction['deltas']> {
    if (entries.length === 0) return [];
    await this.ledgerRepository.insertEntries(entries);
    const totals = this.totalsByItem(entries);
    await this.ledgerRepository.saveOnHand(
      [...totals].map(([id, delta]) => ({
        id,
        quantityOnHand: fromThousandths(toThousandths(this.itemOf(items, id).quantityOnHand) + delta),
      })),
    );
    return [...totals].map(([itemId, delta]) => ({ itemId, delta: fromThousandths(delta) }));
  }

  private totalsByItem(entries: ILedgerEntry[]): Map<string, number> {
    const totals = new Map<string, number>();
    for (const entry of entries) {
      const previous = totals.get(entry.inventoryItemId) ?? 0;
      totals.set(entry.inventoryItemId, previous + toThousandths(entry.deltaQuantity));
    }
    return totals;
  }

  private itemOf(items: Map<string, ILedgerItem>, id: string): ILedgerItem {
    const item = items.get(id);
    if (!item) throw new Error(`Stock item ${id} was not locked`);
    return item;
  }

  private uniqueSorted(ids: string[]): string[] {
    return [...new Set(ids)].sort();
  }
}
