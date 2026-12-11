import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { DomainException } from '../../../common/domain-exception.js';
import type { IContainerOpen, IUndoCommand, IUndoOutcome, IUndoResult } from '../domain/container-open.types.js';
import { IContainerOpenRepository } from '../domain/ports/container-open.repository.port.js';
import { IStockItemRepository } from '../domain/ports/stock-item.repository.port.js';
import { IStockLedgerRepository } from '../domain/ports/stock-ledger.repository.port.js';
import type { StockChange } from '../domain/stock-ledger.types.js';
import { fromThousandths, toThousandths } from '../domain/stock-quantity.js';
import { StockAvailabilityService } from './stock-availability.service.js';
import { StockDeductionService } from './stock-deduction.service.js';

const UNDO_WINDOW_SECONDS = 5;
const NO_CHANGE: StockChange = { crossings: [] };

/** Undo of a wrong "เปิดของใหม่" tap, by its opener within 5 s (BRIEF-094 P-4, ui.md G3). */
@Injectable()
export class ContainerUndoService {
  public constructor(
    private readonly containerOpenRepository: IContainerOpenRepository,
    private readonly stockItemRepository: IStockItemRepository,
    private readonly ledgerRepository: IStockLedgerRepository,
    private readonly stockDeduction: StockDeductionService,
    private readonly stockAvailability: StockAvailabilityService,
  ) {}

  // P-11: the sink runs after the transaction returned.
  public async undo(command: IUndoCommand): Promise<IUndoResult> {
    const outcome = await this.undoLocked(command);
    await this.stockAvailability.notifyStockChanged(outcome.change);
    return outcome.result;
  }

  // P-4 order: lock the item, then the open; un-resolve overrides before the stock answer, so L3 clears after.
  @Transactional()
  private async undoLocked(command: IUndoCommand): Promise<IUndoOutcome> {
    const open = await this.lockOpenWithItem(command.openId);
    if (open.undoneAt) return { result: { id: open.id, undoneAt: open.undoneAt }, change: NO_CHANGE };
    this.verifyOpener(open, command.staffId);
    await this.verifyUndoWindow(open);
    const undone = await this.containerOpenRepository.markUndone(open.id);
    await this.stockAvailability.reopenOverridesOf(open.id);
    const change = await this.answerLoss(open, command.staffId);
    return { result: { id: undone.id, undoneAt: this.undoneAtOf(undone) }, change };
  }

  private async lockOpenWithItem(openId: string): Promise<IContainerOpen> {
    const target = await this.containerOpenRepository.findById(openId);
    if (!target) throw this.notFound();
    await this.stockItemRepository.lockById(target.inventoryItemId);
    const locked = await this.containerOpenRepository.lockById(openId);
    if (!locked) throw this.notFound();
    return locked;
  }

  private verifyOpener(open: IContainerOpen, staffId: string): void {
    if (open.openedBy === staffId) return;
    throw new DomainException('FORBIDDEN', 'เลิกทำได้เฉพาะคนที่กดเปิด', 403);
  }

  // Age is read with clock_timestamp() after the locks; only the item's latest active open can be undone.
  private async verifyUndoWindow(open: IContainerOpen): Promise<void> {
    const seconds = await this.containerOpenRepository.secondsSinceOpened(open.id);
    const latest = await this.containerOpenRepository.findLatestActive(open.inventoryItemId);
    if (seconds <= UNDO_WINDOW_SECONDS && latest?.id === open.id) return;
    throw new DomainException('UNDO_WINDOW_EXPIRED', 'เลิกทำไม่ได้แล้ว', 409);
  }

  // The open's negative loss row is answered by + the same amount: same snapshot and reference, reason 'undo'.
  private async answerLoss(open: IContainerOpen, staffId: string): Promise<StockChange> {
    const loss = await this.ledgerRepository.findOpenLoss(open.id);
    if (!loss) return NO_CHANGE;
    return await this.stockDeduction.applyStockMoves([
      {
        inventoryItemId: loss.inventoryItemId,
        txType: 'loss',
        deltaQuantity: fromThousandths(-toThousandths(loss.deltaQuantity)),
        unitCostSnapshot: loss.unitCostSnapshot,
        reason: 'undo',
        notes: null,
        referenceType: 'container_open',
        referenceId: open.id,
        createdBy: staffId,
      },
    ]);
  }

  private undoneAtOf(open: IContainerOpen): Date {
    if (!open.undoneAt) throw new Error(`container_open ${open.id} was not marked undone`);
    return open.undoneAt;
  }

  private notFound(): DomainException {
    return new DomainException('NOT_FOUND', 'ไม่พบการเปิดของ', 404);
  }
}
