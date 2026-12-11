import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { StockCountCurrent, StockCountDraft, StockCountResult, StockCountVariance } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { countDifference } from '../domain/count-math.js';
import { IStockCountRepository } from '../domain/ports/stock-count.repository.port.js';
import {
  IStockLedgerRepository,
  type ILedgerEntry,
  type ILedgerItem,
} from '../domain/ports/stock-ledger.repository.port.js';
import type {
  ICountLineInput,
  ICountableLine,
  ICountedLine,
  IConfirmOutcome,
  IDraftOutcome,
  IStockCount,
} from '../domain/stock-count.types.js';
import type { StockChange } from '../domain/stock-ledger.types.js';
import { toThousandths } from '../domain/stock-quantity.js';
import { StaffNamesService } from './staff-names.service.js';
import { StockAvailabilityService } from './stock-availability.service.js';
import { toDraftResponse, toResultResponse, toVarianceResponse } from './stock-count.mapper.js';
import { StockDeductionService } from './stock-deduction.service.js';

const NO_CHANGE: StockChange = { crossings: [] };
const STOCK_COUNT = 'stock_count';
const UNCOUNTABLE = 'รายการนี้นับไม่ได้';

/**
 * Blind stock count (BRIEF-096 P-1 … P-7): draft → submit freezes the system qty → confirm applies the
 * difference and settles claims. Every write takes the count advisory lock first, then the count row, then the
 * items in id order (P-6); no menu lock, so BRIEF-090's menu → stock order is never inverted.
 */
@Injectable()
export class StockCountService {
  public constructor(
    private readonly countRepository: IStockCountRepository,
    private readonly ledgerRepository: IStockLedgerRepository,
    private readonly stockDeduction: StockDeductionService,
    private readonly stockAvailability: StockAvailabilityService,
    private readonly staffNames: StaffNamesService,
  ) {}

  public async putDraft(staffId: string, lines: ICountLineInput[]): Promise<StockCountDraft> {
    const outcome = await this.putDraftLocked(staffId, lines);
    return await this.toDraft(outcome);
  }

  public async current(): Promise<StockCountCurrent> {
    const count = await this.countRepository.findCurrent();
    return await this.toCurrent(count);
  }

  public async submit(): Promise<StockCountVariance> {
    return await this.submitLocked();
  }

  // P-5 / TX-4: the change is published only after the confirm transaction returned.
  public async confirm(countId: string, staffId: string): Promise<StockCountResult> {
    const outcome = await this.confirmLocked(countId, staffId);
    await this.stockAvailability.notifyStockChanged(outcome.change);
    return outcome.result;
  }

  // P-1: state and line checks before any write; a draft is created only when there is no current count.
  @Transactional()
  private async putDraftLocked(staffId: string, lines: ICountLineInput[]): Promise<IDraftOutcome> {
    await this.countRepository.lockCounts();
    const current = await this.findEditable();
    await this.verifyCountable(lines.map((line) => line.inventoryItemId));
    const count = current ?? (await this.countRepository.createDraft(staffId));
    await this.countRepository.replaceLines(count.id, lines);
    return { count, lines: await this.countRepository.findDraftLines(count.id) };
  }

  private async verifyCountable(itemIds: readonly string[]): Promise<void> {
    const uncountable = await this.countRepository.findUncountable(itemIds);
    if (uncountable.length > 0) throw new DomainException('VALIDATION_ERROR', UNCOUNTABLE, 400);
  }

  // AC 8: a submitted count answers 409 whatever the lines are; null = no current count yet.
  private async findEditable(): Promise<IStockCount | null> {
    const current = await this.countRepository.findCurrent();
    if (current?.status === 'submitted') {
      throw new DomainException('CONFLICT', 'มีการนับที่รอยืนยันอยู่', 409);
    }
    return current;
  }

  // P-4: a second submit (sequential or queued on the lock) answers with the stored variance.
  @Transactional()
  private async submitLocked(): Promise<StockCountVariance> {
    await this.countRepository.lockCounts();
    const count = await this.requireCurrent();
    if (count.status === 'submitted') return await this.buildVariance(count);
    await this.freezeSystemQty(count);
    return await this.buildVariance(await this.countRepository.markSubmitted(count.id));
  }

  private async requireCurrent(): Promise<IStockCount> {
    const count = await this.countRepository.findCurrent();
    if (!count) throw new DomainException('NOT_FOUND', 'ไม่มีการนับที่เปิดอยู่', 404);
    return count;
  }

  // P-4: lock the count row, then the counted items in id order; system qty = the locked on-hand.
  private async freezeSystemQty(count: IStockCount): Promise<void> {
    await this.countRepository.lockById(count.id);
    const lines = await this.countRepository.findCountedLines(count.id);
    if (lines.length === 0) throw new DomainException('VALIDATION_ERROR', 'ยังไม่ได้นับรายการใด', 400);
    const items = await this.lockItemsOf(lines);
    this.verifyStillCountable(lines, items);
    await this.countRepository.freezeSystemQty(
      count.id,
      lines.map((line) => ({ inventoryItemId: line.inventoryItemId, systemQty: this.itemOf(items, line).quantityOnHand })),
    );
  }

  private verifyStillCountable(lines: readonly ICountedLine[], items: Map<string, ILedgerItem>): void {
    const allCountable = lines.every((line) => this.isCountable(items.get(line.inventoryItemId)));
    if (!allCountable) throw new DomainException('VALIDATION_ERROR', UNCOUNTABLE, 400);
  }

  private async buildVariance(count: IStockCount): Promise<StockCountVariance> {
    const lines = await this.countRepository.findVarianceLines(count.id);
    return toVarianceResponse(count, lines);
  }

  @Transactional()
  private async confirmLocked(countId: string, staffId: string): Promise<IConfirmOutcome> {
    await this.countRepository.lockCounts();
    const count = await this.requireConfirmable(countId);
    if (count.status === 'confirmed') return { result: await this.buildResult(count), change: NO_CHANGE };
    const change = await this.applyCount(count, staffId);
    const confirmed = await this.countRepository.markConfirmed(count.id, staffId);
    return { result: await this.buildResult(confirmed), change };
  }

  private async requireConfirmable(countId: string): Promise<IStockCount> {
    const count = await this.countRepository.lockById(countId);
    if (!count) throw new DomainException('NOT_FOUND', 'ไม่พบการนับสต็อก', 404);
    if (count.status === 'draft') {
      throw new DomainException('INVALID_STATE_TRANSITION', 'การนับนี้ยังไม่ได้ส่งยอด', 409);
    }
    return count;
  }

  // P-5: skip lines whose item is no longer countable → settle claims first → count rows → L3 clear.
  private async applyCount(count: IStockCount, staffId: string): Promise<StockChange> {
    const lines = await this.countRepository.findCountedLines(count.id);
    const countable = await this.lockCountable(lines);
    await this.stockAvailability.resolveOverridesAtCount({
      countId: count.id,
      lines: countable.map((entry) => ({
        inventoryItemId: entry.line.inventoryItemId,
        frozenSystemQty: entry.systemQty,
        countedQty: entry.line.countedQty,
      })),
    });
    return await this.stockDeduction.applyStockMoves(this.buildCountEntries(count.id, countable, staffId));
  }

  private async lockCountable(lines: readonly ICountedLine[]): Promise<ICountableLine[]> {
    const items = await this.lockItemsOf(lines);
    return lines.flatMap((line) => {
      const item = items.get(line.inventoryItemId);
      if (!item || !this.isCountable(item)) return [];
      return [{ line, item, systemQty: this.frozenOf(line) }];
    });
  }

  // P-5: delta = counted − frozen system; a zero difference writes no row.
  private buildCountEntries(countId: string, countable: readonly ICountableLine[], staffId: string): ILedgerEntry[] {
    return countable.flatMap((entry) => {
      const difference = countDifference(entry.line.countedQty, entry.systemQty);
      if (toThousandths(difference) === 0) return [];
      return [
        {
          inventoryItemId: entry.item.id,
          txType: 'count' as const,
          deltaQuantity: difference,
          unitCostSnapshot: entry.item.averageCost,
          reason: null,
          notes: null,
          referenceType: STOCK_COUNT,
          referenceId: countId,
          createdBy: staffId,
        },
      ];
    });
  }

  private async buildResult(count: IStockCount): Promise<StockCountResult> {
    const rows = await this.countRepository.findLedgerRows(count.id);
    return toResultResponse(count, rows);
  }

  private async lockItemsOf(lines: readonly ICountedLine[]): Promise<Map<string, ILedgerItem>> {
    const ids = [...new Set(lines.map((line) => line.inventoryItemId))].sort();
    const items = await this.ledgerRepository.lockItems(ids);
    return new Map(items.map((item) => [item.id, item]));
  }

  // Countable = category A / B and active (AC table).
  private isCountable(item: ILedgerItem | undefined): boolean {
    return item !== undefined && item.isActive && item.category !== 'C';
  }

  private itemOf(items: Map<string, ILedgerItem>, line: ICountedLine): ILedgerItem {
    const item = items.get(line.inventoryItemId);
    if (!item) throw new Error(`Stock item ${line.inventoryItemId} was not locked`);
    return item;
  }

  private frozenOf(line: ICountedLine): string {
    if (line.systemQty === null) throw new Error(`Submitted line ${line.inventoryItemId} has no system qty`);
    return line.systemQty;
  }

  private async toCurrent(count: IStockCount | null): Promise<StockCountCurrent> {
    if (!count) return null;
    if (count.status === 'submitted') return await this.buildVariance(count);
    const lines = await this.countRepository.findDraftLines(count.id);
    return await this.toDraft({ count, lines });
  }

  private async toDraft(outcome: IDraftOutcome): Promise<StockCountDraft> {
    const names = await this.staffNames.namesOf([outcome.count.countedBy]);
    return toDraftResponse(outcome.count, outcome.lines, this.nameOf(names, outcome.count.countedBy));
  }

  // StaffNamesService maps every id it was asked for (unknown → null); a missing key cannot happen here.
  private nameOf(names: Map<string, string | null>, staffId: string): string | null {
    const name = names.get(staffId);
    if (name === undefined) throw new Error(`No display name looked up for ${staffId}`);
    return name;
  }
}
