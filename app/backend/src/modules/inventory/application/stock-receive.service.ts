import { Injectable } from '@nestjs/common';
import { computeWeightedAverageCost, reverseWeightedAverageCost } from '../domain/average-cost.js';
import { IRestockRequestRepository } from '../domain/ports/restock-request.repository.port.js';
import {
  IStockLedgerRepository,
  type ILedgerEntry,
  type ILedgerItem,
  type ILedgerRow,
} from '../domain/ports/stock-ledger.repository.port.js';
import type {
  IStockReceiveInput,
  IStockReceiveLine,
  IStockReverseInput,
  StockChange,
} from '../domain/stock-ledger.types.js';
import { StockDeductionService } from './stock-deduction.service.js';

const STOCK_RECEIPT_REF = 'stock_receipt';
const RECEIPT_CANCEL_REASON = 'receipt_cancel';
const EMPTY_CHANGE: StockChange = { crossings: [] };

/**
 * Exported stock port for Purchasing (BRIEF-098 P-1, P-4a, P-4, P-5).
 * Every method joins the caller's database transaction; the caller publishes the returned StockChange after commit.
 */
@Injectable()
export class StockReceiveService {
  public constructor(
    private readonly stockDeduction: StockDeductionService,
    private readonly ledgerRepository: IStockLedgerRepository,
    private readonly restockRepository: IRestockRequestRepository,
  ) {}

  /** P-4a: FOR UPDATE lock in id order on every item of a receipt (incl. category C) before any line insert. */
  public async lockItems(itemIds: readonly string[]): Promise<void> {
    const sorted = this.uniqueSorted(itemIds);
    await this.acquireLocks(sorted);
  }

  /** P-4: writes purchase ledger rows, quantity_on_hand, X4 average_cost, and fulfils open restock requests. */
  public async receive(input: IStockReceiveInput): Promise<StockChange> {
    return await this.receiveLines(input);
  }

  /** BRIEF-104 P-4: reverses a receipt's stock moves and restores P-5 inverse average cost inside caller tx. */
  public async reverseReceive(input: IStockReverseInput): Promise<StockChange> {
    return await this.reverseLines(input);
  }

  private async reverseLines(input: IStockReverseInput): Promise<StockChange> {
    const purchaseRows = await this.ledgerRepository.purchaseRowsFor(input.receiptId);
    if (purchaseRows.length === 0) return EMPTY_CHANGE;
    const itemIds = this.uniqueSorted(purchaseRows.map((row) => row.inventoryItemId));
    const lockedById = await this.loadLockedMap(itemIds);
    const averageUpdates = this.buildReverseAverageUpdates(purchaseRows, lockedById);
    const change = await this.stockDeduction.applyStockMoves(this.buildReversalEntries(input, purchaseRows));
    await this.ledgerRepository.saveAverageCost(averageUpdates);
    return change;
  }

  private async receiveLines(input: IStockReceiveInput): Promise<StockChange> {
    if (input.lines.length === 0) return EMPTY_CHANGE;
    const itemIds = this.uniqueSorted(input.lines.map((line) => line.inventoryItemId));
    const lockedById = await this.loadLockedMap(itemIds);
    const averageUpdates = this.buildAverageUpdates(input.lines, lockedById);
    const change = await this.stockDeduction.applyStockMoves(this.buildLedgerEntries(input));
    await this.ledgerRepository.saveAverageCost(averageUpdates);
    await this.restockRepository.fulfilOpenFor(itemIds);
    return change;
  }

  private async acquireLocks(sortedIds: string[]): Promise<void> {
    if (sortedIds.length === 0) return;
    await this.ledgerRepository.lockItems(sortedIds);
  }

  private async loadLockedMap(sortedIds: string[]): Promise<Map<string, ILedgerItem>> {
    const rows = await this.ledgerRepository.lockItems(sortedIds);
    return new Map(rows.map((row) => [row.id, row]));
  }

  private buildAverageUpdates(
    lines: readonly IStockReceiveLine[],
    lockedById: ReadonlyMap<string, ILedgerItem>,
  ): Array<{ id: string; averageCost: string }> {
    return lines.map((line) => {
      const item = this.requireLockedItem(lockedById, line.inventoryItemId);
      return {
        id: line.inventoryItemId,
        averageCost: computeWeightedAverageCost({
          currentQty: item.quantityOnHand,
          currentAvgCost: item.averageCost,
          incomingQty: line.qtyBase,
          incomingUnitCost: line.unitCostBase,
        }),
      };
    });
  }

  private buildReverseAverageUpdates(
    rows: readonly ILedgerRow[],
    lockedById: ReadonlyMap<string, ILedgerItem>,
  ): Array<{ id: string; averageCost: string }> {
    return rows.flatMap((row) => {
      if (row.unitCostSnapshot === null) return [];
      const item = this.requireLockedItem(lockedById, row.inventoryItemId);
      const nextAvg = reverseWeightedAverageCost({
        currentQty: item.quantityOnHand,
        currentAvgCost: item.averageCost,
        incomingQty: row.deltaQuantity,
        incomingUnitCost: row.unitCostSnapshot,
      });
      if (nextAvg === null || nextAvg === item.averageCost) return [];
      return [{ id: row.inventoryItemId, averageCost: nextAvg }];
    });
  }

  private buildReversalEntries(input: IStockReverseInput, rows: readonly ILedgerRow[]): ILedgerEntry[] {
    return rows.map((row) => ({
      inventoryItemId: row.inventoryItemId,
      txType: 'purchase',
      deltaQuantity: row.deltaQuantity.startsWith('-') ? row.deltaQuantity : `-${row.deltaQuantity}`,
      unitCostSnapshot: row.unitCostSnapshot,
      reason: RECEIPT_CANCEL_REASON,
      notes: null,
      referenceType: STOCK_RECEIPT_REF,
      referenceId: input.receiptId,
      createdBy: input.actorId,
    }));
  }

  private buildLedgerEntries(input: IStockReceiveInput): ILedgerEntry[] {
    return input.lines.map((line) => ({
      inventoryItemId: line.inventoryItemId,
      txType: 'purchase',
      deltaQuantity: line.qtyBase,
      unitCostSnapshot: line.unitCostBase,
      reason: null,
      notes: null,
      referenceType: STOCK_RECEIPT_REF,
      referenceId: input.receiptId,
      createdBy: input.actorId,
    }));
  }

  private requireLockedItem(lockedById: ReadonlyMap<string, ILedgerItem>, id: string): ILedgerItem {
    const item = lockedById.get(id);
    if (!item) throw new Error(`Stock item ${id} was not locked`);
    return item;
  }

  private uniqueSorted(ids: readonly string[]): string[] {
    return [...new Set(ids)].sort();
  }
}
