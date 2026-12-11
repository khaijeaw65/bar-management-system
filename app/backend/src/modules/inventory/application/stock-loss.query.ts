import { Injectable } from '@nestjs/common';
import {
  STOCK_LOSS_MAX_PERIOD_DAYS,
  type LossExplanation,
  type StockLossDetail,
  type StockLossOpen,
  type StockLossQuery,
  type StockLossRow,
} from '@bar/contracts';
import { addDays, businessDate, businessDayStart, daysBetweenInclusive } from '../../../common/business-date.js';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { IStockLossRepository } from '../domain/ports/stock-loss.repository.port.js';
import type {
  IExplanationRow,
  ILossItem,
  ILossOpenRow,
  ILossWindow,
  IStockLossDetail,
  IVenueLossRules,
} from '../domain/stock-loss.types.js';
import { StaffNamesService } from './staff-names.service.js';

const DEFAULT_PERIOD_DAYS = 7;

/** Loss report reads (BRIEF-094 P-6): Bangkok business dates, inclusive; undone opens never count. */
@Injectable()
export class StockLossReport {
  public constructor(
    private readonly stockLossRepository: IStockLossRepository,
    private readonly staffNames: StaffNamesService,
    private readonly clock: Clock,
  ) {}

  public async list(query: StockLossQuery): Promise<StockLossRow[]> {
    const window = await this.windowOf(query);
    return await this.stockLossRepository.listLoss(this.buildListQuery(window, query));
  }

  public async detail(inventoryItemId: string, query: StockLossQuery): Promise<StockLossDetail> {
    const window = await this.windowOf(query);
    const item = await this.requireItem(inventoryItemId);
    const detail = await this.loadDetail(item, window);
    return await this.toDetailResponse(detail);
  }

  // Default: the last 7 business days up to today; at most 92 days, from ≤ to.
  private async windowOf(query: StockLossQuery): Promise<ILossWindow> {
    const rules = await this.requireRules();
    const to = query.to ?? businessDate(this.clock.now(), rules.businessDayCutoff);
    const from = query.from ?? addDays(to, 1 - DEFAULT_PERIOD_DAYS);
    this.verifyPeriod(from, to);
    return {
      start: businessDayStart(from, rules.businessDayCutoff),
      end: businessDayStart(addDays(to, 1), rules.businessDayCutoff),
    };
  }

  private async requireRules(): Promise<IVenueLossRules> {
    const rules = await this.stockLossRepository.readVenueRules();
    if (!rules) throw new DomainException('NOT_FOUND', 'ไม่พบร้าน', 404);
    return rules;
  }

  private verifyPeriod(from: string, to: string): void {
    const days = daysBetweenInclusive(from, to);
    if (days < 1) throw new DomainException('VALIDATION_ERROR', 'วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น', 400);
    if (days > STOCK_LOSS_MAX_PERIOD_DAYS) {
      throw new DomainException('VALIDATION_ERROR', `ช่วงเวลาต้องไม่เกิน ${STOCK_LOSS_MAX_PERIOD_DAYS} วัน`, 400);
    }
  }

  private buildListQuery(window: ILossWindow, query: StockLossQuery): { start: Date; end: Date; flaggedOnly: boolean } {
    return { start: window.start, end: window.end, flaggedOnly: query.flagged === 'true' };
  }

  private async requireItem(inventoryItemId: string): Promise<ILossItem> {
    const item = await this.stockLossRepository.findLossItem(inventoryItemId);
    if (!item) throw new DomainException('NOT_FOUND', 'ไม่พบรายการสต็อก', 404);
    return item;
  }

  private async loadDetail(item: ILossItem, window: ILossWindow): Promise<IStockLossDetail> {
    const opens = await this.stockLossRepository.listItemOpens({
      inventoryItemId: item.id,
      start: window.start,
      end: window.end,
    });
    const openIds = opens.map((open) => open.id);
    const explanations = await this.stockLossRepository.listExplanations(openIds);
    const overrides = await this.stockLossRepository.listResolvedOverrides(openIds);
    // BRIEF-096 P-9: claims settled at a count in the window are listed next to the open-resolved ones.
    const countOverrides = await this.stockLossRepository.listCountResolvedOverrides({
      inventoryItemId: item.id,
      start: window.start,
      end: window.end,
    });
    return { item, opens, explanations, overrides: [...overrides, ...countOverrides] };
  }

  private async toDetailResponse(detail: IStockLossDetail): Promise<StockLossDetail> {
    const names = await this.staffNames.namesOf([
      ...detail.opens.map((open) => open.openedBy),
      ...detail.explanations.map((row) => row.createdBy),
    ]);
    return {
      item: detail.item,
      opens: detail.opens.map((open) => this.toOpenResponse(open, detail.explanations, names)),
      overrides: detail.overrides.map((row) => ({
        id: row.id,
        menuItemId: row.menuItemId,
        claimedQty: row.claimedQty,
        status: row.status,
        unmetQty: row.unmetQty,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  private toOpenResponse(
    open: ILossOpenRow,
    explanations: readonly IExplanationRow[],
    names: Map<string, string | null>,
  ): StockLossOpen {
    return {
      id: open.id,
      openedAt: open.openedAt.toISOString(),
      openedBy: { staffId: open.openedBy, displayName: this.nameOf(names, open.openedBy) },
      size: open.size,
      used: open.used,
      missing: open.missing,
      pct: open.pct,
      overThreshold: open.overThreshold,
      soldBeyond: open.soldBeyond,
      explanations: explanations
        .filter((row) => row.containerOpenId === open.id)
        .map((row) => this.toExplanationResponse(row, names)),
    };
  }

  private toExplanationResponse(row: IExplanationRow, names: Map<string, string | null>): LossExplanation {
    return {
      id: row.id,
      qty: row.qty,
      reason: row.reason,
      note: row.note,
      createdBy: { staffId: row.createdBy, displayName: this.nameOf(names, row.createdBy) },
      createdAt: row.createdAt.toISOString(),
    };
  }

  private nameOf(names: Map<string, string | null>, staffId: string): string | null {
    const name = names.get(staffId);
    return name === undefined ? null : name;
  }
}
