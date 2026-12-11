import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { DomainException } from '../../../common/domain-exception.js';
import { IStockItemRepository } from '../domain/ports/stock-item.repository.port.js';
import { IStockLedgerRepository, type ILedgerEntry, type ILedgerRow } from '../domain/ports/stock-ledger.repository.port.js';
import type { IAdjustCommand, IAdjustResult } from '../domain/stock-loss.types.js';
import type { IStockItem } from '../domain/stock-item.types.js';
import type { StockChange } from '../domain/stock-ledger.types.js';
import { fromThousandths, toThousandths } from '../domain/stock-quantity.js';
import { StockAvailabilityService } from './stock-availability.service.js';
import { StockDeductionService } from './stock-deduction.service.js';

const MANUAL = 'manual';

/**
 * Manual stock adjustment (BRIEF-094 P-8). The controller's Idempotency gate is the first layer; this is the DB
 * backstop: under the item lock an existing 'manual' row with the same clientKey is replayed, never written twice.
 */
@Injectable()
export class StockAdjustmentService {
  public constructor(
    private readonly stockItemRepository: IStockItemRepository,
    private readonly ledgerRepository: IStockLedgerRepository,
    private readonly stockDeduction: StockDeductionService,
    private readonly stockAvailability: StockAvailabilityService,
  ) {}

  // P-11: the sink runs after the transaction returned.
  public async adjust(command: IAdjustCommand): Promise<IAdjustResult> {
    const outcome = await this.adjustLocked(command);
    await this.stockAvailability.notifyStockChanged(outcome.change);
    return outcome.result;
  }

  @Transactional()
  private async adjustLocked(command: IAdjustCommand): Promise<{ result: IAdjustResult; change: StockChange }> {
    const item = await this.lockItem(command.inventoryItemId);
    const existing = await this.ledgerRepository.findManualAdjustment(command.clientKey);
    if (existing) return { result: this.replay(existing, command, item), change: { crossings: [] } };
    this.verifyAdjustable(item);
    const change = await this.stockDeduction.applyStockMoves([this.buildEntry(command, item)]);
    const written = await this.requireWritten(command.clientKey);
    return { result: { transactionId: written.id, quantityOnHand: this.onHandAfter(change, item) }, change };
  }

  private async lockItem(inventoryItemId: string): Promise<IStockItem> {
    const item = await this.stockItemRepository.lockById(inventoryItemId);
    if (!item) throw new DomainException('NOT_FOUND', 'ไม่พบรายการสต็อก', 404);
    return item;
  }

  // Same key, other item, direction or qty → 409; otherwise the stored row with today's on-hand.
  private replay(existing: ILedgerRow, command: IAdjustCommand, item: IStockItem): IAdjustResult {
    const sameItem = existing.inventoryItemId === command.inventoryItemId;
    const sameDelta = toThousandths(existing.deltaQuantity) === this.signedDelta(command);
    if (!sameItem || !sameDelta) {
      throw new DomainException('IDEMPOTENCY_KEY_REUSED', 'รหัสคำขอนี้ใช้กับการปรับยอดอื่นแล้ว', 409);
    }
    return { transactionId: existing.id, quantityOnHand: item.quantityOnHand };
  }

  private verifyAdjustable(item: IStockItem): void {
    if (!item.isActive) throw new DomainException('INVENTORY_ITEM_ARCHIVED', 'รายการนี้ปิดใช้งานแล้ว', 409);
    if (item.category === 'C') throw new DomainException('VALIDATION_ERROR', 'รายการหมวด C ไม่นับสต็อก', 400);
  }

  private buildEntry(command: IAdjustCommand, item: IStockItem): ILedgerEntry {
    return {
      inventoryItemId: item.id,
      txType: 'adjustment',
      deltaQuantity: fromThousandths(this.signedDelta(command)),
      unitCostSnapshot: item.averageCost,
      reason: command.reason,
      notes: command.note,
      referenceType: MANUAL,
      referenceId: command.clientKey,
      createdBy: command.staffId,
    };
  }

  private signedDelta(command: IAdjustCommand): number {
    const qty = toThousandths(command.qty);
    return command.direction === 'in' ? qty : -qty;
  }

  private async requireWritten(clientKey: string): Promise<ILedgerRow> {
    const written = await this.ledgerRepository.findManualAdjustment(clientKey);
    if (!written) throw new Error(`adjustment ${clientKey} was not written`);
    return written;
  }

  private onHandAfter(change: StockChange, item: IStockItem): string {
    const crossing = change.crossings.find((candidate) => candidate.inventoryItemId === item.id);
    if (!crossing) throw new Error(`adjustment on ${item.id} moved no stock`);
    return crossing.after;
  }
}
