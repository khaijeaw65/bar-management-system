import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { STOCK_COUNT_MAX_LINES } from '@bar/contracts';
import { In, IsNull, Not, type Repository } from 'typeorm';
import { IStockCountRepository } from '../../domain/ports/stock-count.repository.port.js';
import type {
  ICountLedgerRow,
  ICountLineInput,
  ICountedLine,
  IDraftLine,
  IFrozenQty,
  IStockCount,
  IVarianceLine,
} from '../../domain/stock-count.types.js';
import type { IRawVarianceLine } from './stock-count.rows.js';
import { StockCountLineEntity } from './stock-count-line.entity.js';
import { StockCountEntity } from './stock-count.entity.js';
import {
  DB_NOW_SQL,
  FIND_DRAFT_LINES_SQL,
  FIND_LEDGER_ROWS_SQL,
  FIND_UNCOUNTABLE_SQL,
  FIND_VARIANCE_LINES_SQL,
  FREEZE_SYSTEM_QTY_SQL,
  LOCK_COUNTS_SQL,
} from './stock-count.sql.js';

@Injectable()
export class StockCountTypeormRepository implements IStockCountRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async lockCounts(): Promise<void> {
    await this.txHost.tx.query(LOCK_COUNTS_SQL);
  }

  public async findCurrent(): Promise<IStockCount | null> {
    const row = await this.counts().findOne({ where: { status: In(['draft', 'submitted']) } });
    return row ? this.toCount(row) : null;
  }

  public async lockById(id: string): Promise<IStockCount | null> {
    const row = await this.counts().findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    return row ? this.toCount(row) : null;
  }

  public async createDraft(countedBy: string): Promise<IStockCount> {
    const row = this.counts().create({ status: 'draft', countedBy });
    const saved = await this.counts().save(row);
    return await this.reread(saved.id);
  }

  // Plain line table with no audit columns: P-1 replaces the set by delete + insert.
  public async replaceLines(countId: string, lines: readonly ICountLineInput[]): Promise<void> {
    await this.lines().delete({ countId });
    if (lines.length === 0) return;
    await this.lines().insert(
      lines.map((line) => ({
        countId,
        inventoryItemId: line.inventoryItemId,
        countedQty: line.countedQty,
        systemQty: null,
      })),
    );
  }

  public async findUncountable(itemIds: readonly string[]): Promise<string[]> {
    if (itemIds.length === 0) return [];
    const rows: Array<{ id: string }> = await this.txHost.tx.query(FIND_UNCOUNTABLE_SQL, [[...itemIds]]);
    return rows.map((row) => row.id);
  }

  public async findDraftLines(countId: string): Promise<IDraftLine[]> {
    const rows: IDraftLine[] = await this.txHost.tx.query(FIND_DRAFT_LINES_SQL, [countId]);
    return rows.map((row) => ({
      inventoryItemId: row.inventoryItemId,
      name: row.name,
      unit: row.unit,
      countedQty: row.countedQty,
    }));
  }

  public async findCountedLines(countId: string): Promise<ICountedLine[]> {
    const rows = await this.lines().find({
      where: { countId, countedQty: Not(IsNull()) },
      order: { inventoryItemId: 'ASC' },
      // NEST-44: a draft holds at most STOCK_COUNT_MAX_LINES lines (P-1), so the cap never cuts a real count.
      take: STOCK_COUNT_MAX_LINES,
    });
    return rows.map((row) => ({
      inventoryItemId: row.inventoryItemId,
      countedQty: this.countedOf(row),
      systemQty: row.systemQty,
    }));
  }

  public async freezeSystemQty(countId: string, frozen: readonly IFrozenQty[]): Promise<void> {
    await this.txHost.tx.query(FREEZE_SYSTEM_QTY_SQL, [
      countId,
      frozen.map((row) => row.inventoryItemId),
      frozen.map((row) => row.systemQty),
    ]);
  }

  public async markSubmitted(id: string): Promise<IStockCount> {
    const row = await this.counts().findOneByOrFail({ id });
    row.status = 'submitted';
    row.submittedAt = await this.dbNow();
    await this.counts().save(row);
    return await this.reread(id);
  }

  public async markConfirmed(id: string, confirmedBy: string): Promise<IStockCount> {
    const row = await this.counts().findOneByOrFail({ id });
    row.status = 'confirmed';
    row.confirmedBy = confirmedBy;
    row.confirmedAt = await this.dbNow();
    await this.counts().save(row);
    return await this.reread(id);
  }

  public async findVarianceLines(countId: string): Promise<IVarianceLine[]> {
    const rows: IRawVarianceLine[] = await this.txHost.tx.query(FIND_VARIANCE_LINES_SQL, [countId]);
    return rows.map((row) => ({
      inventoryItemId: row.inventoryItemId,
      name: row.name,
      unit: row.unit,
      countedQty: row.countedQty,
      systemQty: this.frozenOf(row),
      averageCost: row.averageCost,
    }));
  }

  public async findLedgerRows(countId: string): Promise<ICountLedgerRow[]> {
    const rows: ICountLedgerRow[] = await this.txHost.tx.query(FIND_LEDGER_ROWS_SQL, [countId]);
    return rows.map((row) => ({ deltaQuantity: row.deltaQuantity, unitCostSnapshot: row.unitCostSnapshot }));
  }

  private counts(): Repository<StockCountEntity> {
    return this.txHost.tx.getRepository(StockCountEntity);
  }

  private lines(): Repository<StockCountLineEntity> {
    return this.txHost.tx.getRepository(StockCountLineEntity);
  }

  // The transaction's own now(), so submitted_at / confirmed_at read like every other DB timestamp.
  private async dbNow(): Promise<Date> {
    const rows: Array<{ now: Date }> = await this.txHost.tx.query(DB_NOW_SQL);
    const found = rows[0];
    if (!found) throw new Error('now() returned no row');
    return found.now;
  }

  private async reread(id: string): Promise<IStockCount> {
    return this.toCount(await this.counts().findOneByOrFail({ id }));
  }

  private countedOf(row: StockCountLineEntity): string {
    if (row.countedQty === null) throw new Error(`Count line ${row.inventoryItemId} has no counted qty`);
    return row.countedQty;
  }

  private frozenOf(row: IRawVarianceLine): string {
    if (row.systemQty === null) throw new Error(`Submitted line ${row.inventoryItemId} has no system qty`);
    return row.systemQty;
  }

  private toCount(row: StockCountEntity): IStockCount {
    return {
      id: row.id,
      status: row.status,
      countedBy: row.countedBy,
      submittedAt: row.submittedAt,
      confirmedBy: row.confirmedBy,
      confirmedAt: row.confirmedAt,
    };
  }
}
