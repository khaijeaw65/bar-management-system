import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { DomainException } from '../../../common/domain-exception.js';
import { StockReceiveService } from '../../inventory/application/stock-receive.service.js';
import type { StockChange } from '../../inventory/domain/stock-ledger.types.js';
import { IPurchaseOrderRepository } from '../domain/ports/purchase-order.repository.port.js';
import { IReceiptRepository } from '../domain/ports/receipt.repository.port.js';
import type { IPurchaseOrderRecord } from '../domain/purchasing.types.js';
import type {
  ICancelReceiptCommand,
  ICancelReceiptResult,
  ILockedReceipt,
  IReceiptView,
} from '../domain/receipt.types.js';

const EMPTY_CHANGE: StockChange = { crossings: [] };

/**
 * Transactional core of POST /purchasing/receipts/:id/cancel (BRIEF-104 P-9, P-10).
 * Lock order: PO (if present) → receipt → items in id order → later-receipt check → reverseReceive → PO status.
 */
@Injectable()
export class ReceiptCanceller {
  public constructor(
    private readonly receiptRepository: IReceiptRepository,
    private readonly poRepository: IPurchaseOrderRepository,
    private readonly stockReceive: StockReceiveService,
  ) {}

  @Transactional()
  public async cancel(command: ICancelReceiptCommand): Promise<ICancelReceiptResult> {
    const initial = await this.requireReceipt(command.receiptId);
    const lockedPo = await this.lockPoIfPresent(initial.po?.id ?? null);
    return await this.applyCancelUnderLocks(command, initial, lockedPo);
  }

  private async applyCancelUnderLocks(
    command: ICancelReceiptCommand,
    initial: IReceiptView,
    lockedPo: IPurchaseOrderRecord | null,
  ): Promise<ICancelReceiptResult> {
    const locked = await this.requireLockedReceipt(command.receiptId);
    if (locked.cancelledAt !== null) return await this.buildReplayResult(command.receiptId);
    const itemIds = this.itemIdsOf(initial);
    await this.stockReceive.lockItems(itemIds);
    await this.assertNoLaterActive(command.receiptId, itemIds);
    const change = await this.stockReceive.reverseReceive({
      receiptId: command.receiptId,
      actorId: command.actorId,
    });
    await this.receiptRepository.saveCancelled(command.receiptId, new Date(), command.actorId);
    await this.reopenPoIfPresent(lockedPo);
    const receipt = await this.requireReceipt(command.receiptId);
    return { receipt, change, replayed: false, lineCount: receipt.lines.length };
  }

  private async requireReceipt(id: string): Promise<IReceiptView> {
    const receipt = await this.receiptRepository.findById(id);
    if (!receipt) throw new DomainException('NOT_FOUND', 'ไม่พบใบรับสินค้า', 404);
    return receipt;
  }

  private async lockPoIfPresent(poId: string | null): Promise<IPurchaseOrderRecord | null> {
    if (poId === null) return null;
    return await this.poRepository.lockById(poId);
  }

  private async requireLockedReceipt(id: string): Promise<ILockedReceipt> {
    const locked = await this.receiptRepository.lockById(id);
    if (!locked) throw new DomainException('NOT_FOUND', 'ไม่พบใบรับสินค้า', 404);
    return locked;
  }

  private async buildReplayResult(id: string): Promise<ICancelReceiptResult> {
    const receipt = await this.requireReceipt(id);
    return { receipt, change: EMPTY_CHANGE, replayed: true, lineCount: receipt.lines.length };
  }

  private itemIdsOf(receipt: IReceiptView): string[] {
    return receipt.lines.flatMap((line) => (line.inventoryItemId !== null ? [line.inventoryItemId] : []));
  }

  private async assertNoLaterActive(receiptId: string, itemIds: readonly string[]): Promise<void> {
    const blocked = await this.receiptRepository.hasLaterActiveFor(receiptId, itemIds);
    if (blocked) {
      throw new DomainException(
        'RECEIPT_CANCEL_BLOCKED',
        'มีใบรับที่ใหม่กว่าใช้รายการนี้แล้ว — ใช้การปรับสต็อกแทน',
        409,
      );
    }
  }

  private async reopenPoIfPresent(lockedPo: IPurchaseOrderRecord | null): Promise<void> {
    if (!lockedPo) return;
    await this.poRepository.saveStatus(lockedPo.id, 'sent', lockedPo.sentAt);
  }
}
