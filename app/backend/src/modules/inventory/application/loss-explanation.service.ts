import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { LossExplanation } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import type { IContainerOpen } from '../domain/container-open.types.js';
import { IContainerOpenRepository } from '../domain/ports/container-open.repository.port.js';
import { IStockLossRepository } from '../domain/ports/stock-loss.repository.port.js';
import type { IExplainCommand, IExplanationRow } from '../domain/stock-loss.types.js';
import { fromThousandths, toThousandths } from '../domain/stock-quantity.js';
import { StaffNamesService } from './staff-names.service.js';

/** "ตัดออกมีเหตุผล" (BRIEF-094 P-7, design C4): moves part of a container's missing to explained; stock unchanged. */
@Injectable()
export class LossExplanationService {
  public constructor(
    private readonly containerOpenRepository: IContainerOpenRepository,
    private readonly stockLossRepository: IStockLossRepository,
    private readonly staffNames: StaffNamesService,
  ) {}

  /** Commits the row; the caller presents it separately, so a failed name read never undoes an idempotency claim. */
  public async explain(command: IExplainCommand): Promise<IExplanationRow> {
    return await this.writeExplanation(command);
  }

  public async present(row: IExplanationRow): Promise<LossExplanation> {
    const names = await this.staffNames.namesOf([row.createdBy]);
    return this.toResponse(row, names);
  }

  // The open row lock holds undone_at and Σ explained still until the insert (TX-2).
  @Transactional()
  private async writeExplanation(command: IExplainCommand): Promise<IExplanationRow> {
    const open = await this.lockOpen(command.openId);
    const missing = this.explainableMissing(open);
    const explained = await this.stockLossRepository.sumExplained(open.id);
    this.verifyQty(command.qty, missing, explained);
    return await this.stockLossRepository.insertExplanation({
      containerOpenId: open.id,
      qty: fromThousandths(toThousandths(command.qty)),
      reason: command.reason,
      note: command.note,
      createdBy: command.staffId,
    });
  }

  private async lockOpen(openId: string): Promise<IContainerOpen> {
    const open = await this.containerOpenRepository.lockById(openId);
    if (!open) throw new DomainException('NOT_FOUND', 'ไม่พบการเปิดของ', 404);
    return open;
  }

  private explainableMissing(open: IContainerOpen): string {
    if (open.undoneAt) throw new DomainException('VALIDATION_ERROR', 'การเปิดนี้ถูกเลิกทำแล้ว', 400);
    if (open.missing === null) throw new DomainException('VALIDATION_ERROR', 'การเปิดครั้งแรกไม่มีของหาย', 400);
    return open.missing;
  }

  private verifyQty(qty: string, missing: string, explained: string): void {
    const remaining = toThousandths(missing) - toThousandths(explained);
    if (toThousandths(qty) <= remaining) return;
    throw new DomainException('VALIDATION_ERROR', `ไม่เกิน ${fromThousandths(Math.max(0, remaining))} ที่หายในขวดนี้`, 400);
  }

  private toResponse(row: IExplanationRow, names: Map<string, string | null>): LossExplanation {
    const name = names.get(row.createdBy);
    return {
      id: row.id,
      qty: row.qty,
      reason: row.reason,
      note: row.note,
      createdBy: { staffId: row.createdBy, displayName: name === undefined ? null : name },
      createdAt: row.createdAt.toISOString(),
    };
  }
}
