import { Injectable, Logger } from '@nestjs/common';
import {
  IStockAvailabilityRepository,
  type IInventoryMenuPair,
} from '../domain/ports/stock-availability.repository.port.js';
import {
  IStockLedgerRepository,
  type ILedgerEntry,
  type ILedgerItem,
  type IRecipeUse,
  type IUsageRow,
} from '../domain/ports/stock-ledger.repository.port.js';
import { StockBlockedError } from '../domain/stock-availability.errors.js';
import type {
  PlacedLine,
  ReturnMode,
  StockChange,
  StockCrossing,
  StockDeduction,
} from '../domain/stock-ledger.types.js';
import { fromThousandths, toThousandths } from '../domain/stock-quantity.js';

// Order rows carry their line as the reference and never a reason or note (BRIEF-087 P-7, BRIEF-094 P-11).
const ORDER_ITEM = 'order_item';

/**
 * Orders take stock; voids give it back or record waste (BRIEF-087, BRIEF-090). Every method except logDeducted
 * runs inside the caller's transaction, so a failure here rolls the order back with it (I-2).
 */
@Injectable()
export class StockDeductionService {
  private readonly logger = new Logger(StockDeductionService.name);

  public constructor(
    private readonly ledgerRepository: IStockLedgerRepository,
    private readonly availabilityRepository: IStockAvailabilityRepository,
  ) {}

  // P-5 … P-9: lock items, verify none blocked under lock, then write usage rows + one save.
  public async deductForOrder(orderId: string, lines: PlacedLine[], actorId: string | null): Promise<StockDeduction> {
    const uses = await this.ledgerRepository.recipeUsesFor(this.uniqueSorted(lines.map((line) => line.variantId)));
    const tracked = await this.lockTracked(uses.map((use) => use.inventoryItemId));
    await this.verifyNotBlocked(lines, uses, tracked);
    const entries = this.buildUsageEntries(lines, uses, tracked, actorId);
    return await this.applyDeduction(orderId, entries, tracked);
  }

  // P-7: amounts come from the line's own usage rows, never from the current recipe.
  public async returnForVoidedLines(
    orderItemIds: string[],
    mode: ReturnMode,
    actorId: string | null,
  ): Promise<StockChange> {
    const usages = await this.unansweredUsages(orderItemIds);
    const entries = this.buildReturnEntries(usages, mode, actorId);
    return await this.writeReturn(entries, mode);
  }

  /**
   * BRIEF-094 P-11: any non-order stock move (open loss, undo, adjustment). Locks its items in id order — a
   * re-lock of an item the caller already holds is a no-op — then writes rows, one save, crossings, L3 clear.
   * Joins the caller's transaction; the caller publishes the returned change after commit.
   */
  public async applyStockMoves(entries: ILedgerEntry[]): Promise<StockChange> {
    const items = await this.lockAll(entries.map((entry) => entry.inventoryItemId));
    const applied = await this.applyEntries(entries, items);
    return this.toChange(applied.crossings);
  }

  private toChange(crossings: StockCrossing[]): StockChange {
    return { crossings };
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

  // BRIEF-090 P-5: exact check under the stock lock, before any ledger write.
  private async verifyNotBlocked(
    lines: readonly PlacedLine[],
    uses: readonly IRecipeUse[],
    tracked: Map<string, ILedgerItem>,
  ): Promise<void> {
    const candidates = this.blockingCandidates(lines, uses, tracked);
    if (candidates.length === 0) return;
    const openKeys = await this.openOverrideKeys(candidates);
    const blockedVariants = [...new Set(
      candidates
        .filter((candidate) => !openKeys.has(`${candidate.inventoryItemId}:${candidate.menuItemId}`))
        .map((candidate) => candidate.variantId),
    )];
    if (blockedVariants.length > 0) throw new StockBlockedError(blockedVariants);
  }

  private blockingCandidates(
    lines: readonly PlacedLine[],
    uses: readonly IRecipeUse[],
    tracked: Map<string, ILedgerItem>,
  ): Array<{ variantId: string; inventoryItemId: string; menuItemId: string }> {
    return lines.flatMap((line) =>
      uses
        .filter((use) => use.variantId === line.variantId && this.isAuto86Depleted(tracked.get(use.inventoryItemId)))
        .map((use) => ({
          variantId: line.variantId,
          inventoryItemId: use.inventoryItemId,
          menuItemId: line.menuItemId,
        })),
    );
  }

  private isAuto86Depleted(item: ILedgerItem | undefined): boolean {
    if (!item || !item.auto86Enabled) return false;
    return toThousandths(item.quantityOnHand) <= 0;
  }

  private async openOverrideKeys(
    candidates: readonly IInventoryMenuPair[],
  ): Promise<Set<string>> {
    const uniquePairs = this.uniquePairs(candidates);
    const open = await this.availabilityRepository.findOpenOverridesForPairs(uniquePairs);
    return new Set(open.map((pair) => `${pair.inventoryItemId}:${pair.menuItemId}`));
  }

  private uniquePairs(candidates: readonly IInventoryMenuPair[]): IInventoryMenuPair[] {
    const seen = new Map<string, IInventoryMenuPair>();
    for (const candidate of candidates) {
      seen.set(`${candidate.inventoryItemId}:${candidate.menuItemId}`, {
        inventoryItemId: candidate.inventoryItemId,
        menuItemId: candidate.menuItemId,
      });
    }
    return [...seen.values()];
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
          reason: null,
          notes: null,
          referenceType: ORDER_ITEM,
          referenceId: line.orderItemId,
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
        reason: null,
        notes: null,
        referenceType: ORDER_ITEM,
        referenceId: usage.orderItemId,
        createdBy: actorId,
      });
      const amount = fromThousandths(-toThousandths(usage.deltaQuantity));
      if (mode === 'cancel') return [answer('cancel', amount)];
      return [answer('usage', amount), answer('waste', usage.deltaQuantity)];
    });
  }

  // waste leaves quantity_on_hand alone, so it takes no item lock and returns no crossings (P-7).
  private async writeReturn(entries: ILedgerEntry[], mode: ReturnMode): Promise<StockChange> {
    if (entries.length === 0) return { crossings: [] };
    if (mode === 'waste') {
      await this.ledgerRepository.insertEntries(entries);
      return { crossings: [] };
    }
    const items = await this.lockAll(entries.map((entry) => entry.inventoryItemId));
    const applied = await this.applyEntries(entries, items);
    return { crossings: applied.crossings };
  }

  private async applyDeduction(
    orderId: string,
    entries: ILedgerEntry[],
    tracked: Map<string, ILedgerItem>,
  ): Promise<StockDeduction> {
    const applied = await this.applyEntries(entries, tracked);
    return { orderId, deltas: applied.deltas, crossings: applied.crossings };
  }

  // Writes ledger rows, saves quantity_on_hand (one save, NEST-51), and clears overrides on <=0 -> >0 (P-12).
  private async applyEntries(
    entries: ILedgerEntry[],
    items: Map<string, ILedgerItem>,
  ): Promise<{ deltas: StockDeduction['deltas']; crossings: StockCrossing[] }> {
    if (entries.length === 0) return { deltas: [], crossings: [] };
    await this.ledgerRepository.insertEntries(entries);
    const totals = this.totalsByItem(entries);
    const crossings = this.buildCrossings(totals, items);
    await this.ledgerRepository.saveOnHand(
      crossings.map((crossing) => ({ id: crossing.inventoryItemId, quantityOnHand: crossing.after })),
    );
    await this.clearRestoredOverrides(crossings);
    const deltas = [...totals].map(([itemId, delta]) => ({ itemId, delta: fromThousandths(delta) }));
    return { deltas, crossings };
  }

  private buildCrossings(totals: Map<string, number>, items: Map<string, ILedgerItem>): StockCrossing[] {
    return [...totals].map(([id, delta]) => {
      const item = this.itemOf(items, id);
      const lowTracked = item.category !== 'C' && item.isActive;
      return {
        inventoryItemId: id,
        name: item.name,
        before: item.quantityOnHand,
        after: fromThousandths(toThousandths(item.quantityOnHand) + delta),
        lowStockThreshold: item.lowStockThreshold,
        auto86Tracked: lowTracked && item.auto86Enabled,
        lowTracked,
      };
    });
  }

  // P-12 (L3): clear open overrides when stock crosses from <= 0 to > 0 while holding FOR UPDATE.
  private async clearRestoredOverrides(crossings: readonly StockCrossing[]): Promise<void> {
    const restoredIds = crossings
      .filter((crossing) => toThousandths(crossing.before) <= 0 && toThousandths(crossing.after) > 0)
      .map((crossing) => crossing.inventoryItemId);
    if (restoredIds.length === 0) return;
    await this.availabilityRepository.clearOpenOverrides(restoredIds);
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
