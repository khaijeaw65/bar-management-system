import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { DomainException } from '../../../common/domain-exception.js';
import { ContainerOpenKeyTakenError } from '../domain/container-open.errors.js';
import type {
  IContainerOpen,
  ILossMeasure,
  IOpenCommand,
  IOpenOutcome,
  IOpenResult,
} from '../domain/container-open.types.js';
import { lossAfterCount } from '../domain/count-math.js';
import { measureLoss } from '../domain/loss-math.js';
import { IContainerOpenRepository } from '../domain/ports/container-open.repository.port.js';
import { IStockItemRepository } from '../domain/ports/stock-item.repository.port.js';
import { IStockLossRepository } from '../domain/ports/stock-loss.repository.port.js';
import type { IStockItem } from '../domain/stock-item.types.js';
import type { StockChange } from '../domain/stock-ledger.types.js';
import { fromThousandths, toThousandths } from '../domain/stock-quantity.js';
import { StockAvailabilityService } from './stock-availability.service.js';
import { StockDeductionService } from './stock-deduction.service.js';

const NO_CHANGE: StockChange = { crossings: [] };

/**
 * "เปิดของใหม่" (BRIEF-094 P-1 … P-3, P-5): measures the container just finished, writes its missing amount off
 * as a loss and settles the item's open overrides — all under the item's FOR UPDATE lock. Never takes a menu lock,
 * so it cannot invert BRIEF-090's menu → stock order.
 */
@Injectable()
export class ContainerOpenService {
  private readonly logger = new Logger(ContainerOpenService.name);

  public constructor(
    private readonly stockItemRepository: IStockItemRepository,
    private readonly containerOpenRepository: IContainerOpenRepository,
    private readonly stockLossRepository: IStockLossRepository,
    private readonly stockDeduction: StockDeductionService,
    private readonly stockAvailability: StockAvailabilityService,
  ) {}

  // P-11: the sink and the log run after the transaction returned, outside the 23505 catch.
  public async open(command: IOpenCommand): Promise<IOpenResult> {
    const outcome = await this.openOrReplay(command);
    await this.stockAvailability.notifyStockChanged(outcome.change);
    this.logOpened(outcome);
    return outcome.result;
  }

  // TX-3: a clientKey raced on two items fails the INSERT; it is re-read here, after that transaction rolled back.
  private async openOrReplay(command: IOpenCommand): Promise<IOpenOutcome> {
    try {
      return await this.openLocked(command);
    } catch (error) {
      if (!(error instanceof ContainerOpenKeyTakenError)) throw error;
      return await this.replayRacedKey(command);
    }
  }

  @Transactional()
  private async openLocked(command: IOpenCommand): Promise<IOpenOutcome> {
    const item = await this.lockItem(command.inventoryItemId);
    // P-1 step 2: before the archived / container checks, so a replay after archiving still answers.
    const existing = await this.containerOpenRepository.findByClientKey(command.clientKey);
    if (existing) return await this.replayOutcome(existing, command);
    const containerSize = this.verifyOpenable(item);
    const previous = await this.containerOpenRepository.findLatestActive(item.id);
    const opened = await this.containerOpenRepository.insert({
      inventoryItemId: item.id,
      openedBy: command.staffId,
      clientKey: command.clientKey,
      containerSizeSnapshot: containerSize,
    });
    if (!previous) return this.firstOpenOutcome(opened);
    return await this.settlePrevious(item, previous, opened);
  }

  private async lockItem(inventoryItemId: string): Promise<IStockItem> {
    const item = await this.stockItemRepository.lockById(inventoryItemId);
    if (!item) throw new DomainException('NOT_FOUND', 'ไม่พบรายการสต็อก', 404);
    return item;
  }

  private verifyOpenable(item: IStockItem): string {
    if (!item.isActive) throw new DomainException('INVENTORY_ITEM_ARCHIVED', 'รายการนี้ปิดใช้งานแล้ว', 409);
    if (item.category === 'C') throw new DomainException('VALIDATION_ERROR', 'รายการหมวด C ไม่นับสต็อก', 400);
    if (item.containerSize === null) {
      throw new DomainException('VALIDATION_ERROR', 'รายการนี้ไม่มีขนาดบรรจุ', 400);
    }
    return item.containerSize;
  }

  private firstOpenOutcome(opened: IContainerOpen): IOpenOutcome {
    return {
      result: { id: opened.id, openedAt: opened.openedAt, previous: null },
      change: NO_CHANGE,
      log: { itemId: opened.inventoryItemId, missingPct: null },
    };
  }

  // P-1 steps 5–6: numbers for the previous container, stored on the new row; then the loss row and P-3.
  private async settlePrevious(
    item: IStockItem,
    previous: IContainerOpen,
    opened: IContainerOpen,
  ): Promise<IOpenOutcome> {
    const measure = await this.measurePrevious(previous, opened);
    await this.containerOpenRepository.saveMeasure(opened.id, measure);
    const loss = await this.lossToWrite(previous, opened, measure);
    const change = await this.writeLoss(item, opened, loss);
    await this.stockAvailability.resolveOverridesAtOpen({
      inventoryItemId: item.id,
      openId: opened.id,
      unmetMissing: measure.overThreshold ? measure.missing : null,
    });
    return {
      result: { id: opened.id, openedAt: opened.openedAt, previous: measure },
      change,
      log: { itemId: item.id, missingPct: measure.pct },
    };
  }

  // P-2 / P-13: the threshold is read inside this transaction.
  private async measurePrevious(previous: IContainerOpen, opened: IContainerOpen): Promise<ILossMeasure> {
    const rules = await this.stockLossRepository.readVenueRules();
    if (!rules) throw new DomainException('NOT_FOUND', 'ไม่พบร้าน', 404);
    const intervalDelta = await this.containerOpenRepository.sumIntervalDelta({
      inventoryItemId: opened.inventoryItemId,
      previousOpenId: previous.id,
      currentOpenId: opened.id,
    });
    return measureLoss({
      intervalDelta,
      containerSize: previous.containerSizeSnapshot,
      thresholdPct: rules.lossThresholdPct,
    });
  }

  // BRIEF-096 P-8: a count in the same interval already took part of the missing amount; numbers stay as measured.
  private async lossToWrite(previous: IContainerOpen, opened: IContainerOpen, measure: ILossMeasure): Promise<string> {
    if (toThousandths(measure.missing) <= 0) return measure.missing;
    const countNet = await this.containerOpenRepository.sumIntervalCountDelta({
      inventoryItemId: opened.inventoryItemId,
      previousOpenId: previous.id,
      currentOpenId: opened.id,
    });
    return lossAfterCount(measure.missing, countNet);
  }

  private async writeLoss(item: IStockItem, opened: IContainerOpen, loss: string): Promise<StockChange> {
    const missing = toThousandths(loss);
    if (missing <= 0) return NO_CHANGE;
    return await this.stockDeduction.applyStockMoves([
      {
        inventoryItemId: item.id,
        txType: 'loss',
        deltaQuantity: fromThousandths(-missing),
        unitCostSnapshot: item.averageCost,
        reason: null,
        notes: null,
        referenceType: 'container_open',
        referenceId: opened.id,
        createdBy: opened.openedBy,
      },
    ]);
  }

  private async replayOutcome(existing: IContainerOpen, command: IOpenCommand): Promise<IOpenOutcome> {
    if (existing.inventoryItemId !== command.inventoryItemId) {
      throw new DomainException('IDEMPOTENCY_KEY_REUSED', 'รหัสคำขอนี้ใช้กับรายการอื่นแล้ว', 409);
    }
    return { result: await this.storedResult(existing), change: NO_CHANGE, log: null };
  }

  private async replayRacedKey(command: IOpenCommand): Promise<IOpenOutcome> {
    const existing = await this.containerOpenRepository.findByClientKey(command.clientKey);
    if (!existing) throw new Error(`container_open ${command.clientKey} clashed but cannot be read`);
    return await this.replayOutcome(existing, command);
  }

  // P-1 stored result: `size` is the snapshot of the open this one measured.
  private async storedResult(open: IContainerOpen): Promise<IOpenResult> {
    if (open.usedSincePrevious === null) return { id: open.id, openedAt: open.openedAt, previous: null };
    const measured = await this.containerOpenRepository.findActiveBefore(open);
    if (!measured || open.missing === null || open.missingPct === null) {
      throw new Error(`container_open ${open.id} has numbers but no measured container`);
    }
    return {
      id: open.id,
      openedAt: open.openedAt,
      previous: {
        used: open.usedSincePrevious,
        size: measured.containerSizeSnapshot,
        missing: open.missing,
        pct: open.missingPct,
        overThreshold: open.overThreshold,
        soldBeyond: open.soldBeyond,
      },
    };
  }

  // design Observability: no guest data.
  private logOpened(outcome: IOpenOutcome): void {
    if (!outcome.log) return;
    this.logger.log(`container.open ${JSON.stringify(outcome.log)}`);
  }
}
