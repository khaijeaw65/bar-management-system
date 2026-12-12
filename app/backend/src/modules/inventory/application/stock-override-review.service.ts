import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { StockOverrideRow, StockOverrideRowList, StockOverrideStatus } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import {
  IStockOverrideReviewRepository,
  type IOverrideCheckInput,
  type IOverrideReviewRow,
} from '../domain/ports/stock-override-review.repository.port.js';
import { StaffNamesService } from './staff-names.service.js';

const NOT_FOUND_MESSAGE = 'ไม่พบรายการนี้';

/** BRIEF-108 P-1, P-2: the owner's "ยังมีของ" list and its idempotent ตรวจแล้ว. */
@Injectable()
export class StockOverrideReviewService {
  public constructor(
    private readonly reviewRepository: IStockOverrideReviewRepository,
    private readonly staffNames: StaffNamesService,
  ) {}

  public async list(status: StockOverrideStatus | null): Promise<StockOverrideRowList> {
    const rows = await this.reviewRepository.list(status);
    const names = await this.staffNames.namesOf(this.staffIdsOf(rows));
    return { items: rows.map((row) => this.toResponse(row, names)) };
  }

  public async check(input: IOverrideCheckInput): Promise<StockOverrideRow> {
    const row = await this.checkLocked(input);
    const names = await this.staffNames.namesOf(this.staffIdsOf([row]));
    return this.toResponse(row, names);
  }

  // P-2: lock → unknown 404 → already checked answers the stored row unchanged → stamp the caller.
  @Transactional()
  private async checkLocked(input: IOverrideCheckInput): Promise<IOverrideReviewRow> {
    const locked = await this.reviewRepository.lockCheckedAt(input.overrideId);
    if (!locked) throw new DomainException('NOT_FOUND', NOT_FOUND_MESSAGE, 404);
    if (locked.checkedAt === null) await this.reviewRepository.markChecked(input);
    return await this.requireRow(input.overrideId);
  }

  private async requireRow(id: string): Promise<IOverrideReviewRow> {
    const row = await this.reviewRepository.findRow(id);
    if (!row) throw new DomainException('NOT_FOUND', NOT_FOUND_MESSAGE, 404);
    return row;
  }

  private staffIdsOf(rows: readonly IOverrideReviewRow[]): string[] {
    return rows.flatMap((row) => (row.checkedBy === null ? [row.staffId] : [row.staffId, row.checkedBy]));
  }

  private toResponse(row: IOverrideReviewRow, names: Map<string, string | null>): StockOverrideRow {
    return {
      id: row.id,
      inventoryItemId: row.inventoryItemId,
      itemName: row.itemName,
      unit: row.unit,
      containerName: row.containerName,
      containerSize: row.containerSize,
      menuItemId: row.menuItemId,
      staff: { staffId: row.staffId, displayName: this.nameOf(names, row.staffId) },
      createdAt: row.createdAt.toISOString(),
      systemQty: row.systemQty,
      claimedQty: row.claimedQty,
      status: row.status,
      unmetQty: row.unmetQty,
      unmetValue: row.unmetValue,
      resolvedByType: row.resolvedByType,
      resolvedAt: row.resolvedAt === null ? null : row.resolvedAt.toISOString(),
      clearedAt: row.clearedAt === null ? null : row.clearedAt.toISOString(),
      checkedBy: row.checkedBy === null ? null : { staffId: row.checkedBy, displayName: this.nameOf(names, row.checkedBy) },
      checkedAt: row.checkedAt === null ? null : row.checkedAt.toISOString(),
      checkNote: row.checkNote,
    };
  }

  // An id the IAM lookup did not find reads null (P-13 of BRIEF-094).
  private nameOf(names: Map<string, string | null>, staffId: string): string | null {
    const name = names.get(staffId);
    return name === undefined ? null : name;
  }
}
