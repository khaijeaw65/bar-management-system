import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { StockOverrideStatus } from '@bar/contracts';
import type { Repository } from 'typeorm';
import { readDate, readOptionalDate } from '../../../../common/persistence/row-values.js';
import {
  IStockOverrideReviewRepository,
  type IOverrideCheckInput,
  type IOverrideReviewRow,
} from '../../domain/ports/stock-override-review.repository.port.js';
import { DB_NOW_SQL } from './stock-count.sql.js';
import { FIND_OVERRIDE_SQL, LIST_OVERRIDES_SQL } from './stock-override-review.sql.js';
import { StockOverrideEntity } from './stock-override.entity.js';

@Injectable()
export class StockOverrideReviewTypeormRepository implements IStockOverrideReviewRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async list(status: StockOverrideStatus | null): Promise<IOverrideReviewRow[]> {
    const rows: IOverrideReviewRow[] = await this.txHost.tx.query(LIST_OVERRIDES_SQL, [status]);
    return rows.map((row) => this.toRow(row));
  }

  public async findRow(id: string): Promise<IOverrideReviewRow | null> {
    const rows: IOverrideReviewRow[] = await this.txHost.tx.query(FIND_OVERRIDE_SQL, [id]);
    const found = rows[0];
    return found ? this.toRow(found) : null;
  }

  public async lockCheckedAt(id: string): Promise<{ checkedAt: Date | null } | null> {
    const row = await this.overrides().findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    return row ? { checkedAt: row.checkedAt } : null;
  }

  // Plain entity (no audit columns, BRIEF-090 P-13), still written through save() as every stock row.
  public async markChecked(input: IOverrideCheckInput): Promise<void> {
    const row = await this.overrides().findOneByOrFail({ id: input.overrideId });
    row.checkedBy = input.staffId;
    row.checkedAt = await this.dbNow();
    row.checkNote = input.note;
    await this.overrides().save(row);
  }

  private overrides(): Repository<StockOverrideEntity> {
    return this.txHost.tx.getRepository(StockOverrideEntity);
  }

  private async dbNow(): Promise<Date> {
    const rows: Array<{ now: Date }> = await this.txHost.tx.query(DB_NOW_SQL);
    const found = rows[0];
    if (!found) throw new Error('now() returned no row');
    return found.now;
  }

  private toRow(row: IOverrideReviewRow): IOverrideReviewRow {
    return {
      id: row.id,
      inventoryItemId: row.inventoryItemId,
      itemName: row.itemName,
      unit: row.unit,
      containerName: row.containerName,
      containerSize: row.containerSize,
      menuItemId: row.menuItemId,
      staffId: row.staffId,
      createdAt: readDate(row.createdAt),
      systemQty: row.systemQty,
      claimedQty: row.claimedQty,
      status: row.status,
      unmetQty: row.unmetQty,
      unmetValue: row.unmetValue,
      resolvedByType: row.resolvedByType,
      resolvedAt: readOptionalDate(row.resolvedAt),
      clearedAt: readOptionalDate(row.clearedAt),
      checkedBy: row.checkedBy,
      checkedAt: readOptionalDate(row.checkedAt),
      checkNote: row.checkNote,
    };
  }
}
