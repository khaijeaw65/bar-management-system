import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { IsNull, type Repository } from 'typeorm';
import { ContainerOpenKeyTakenError } from '../../domain/container-open.errors.js';
import type { IContainerOpen, ILossMeasure, INewContainerOpen, IOpenInterval } from '../../domain/container-open.types.js';
import { IContainerOpenRepository } from '../../domain/ports/container-open.repository.port.js';
import { ContainerOpenEntity } from './container-open.entity.js';
import {
  FIND_ACTIVE_BEFORE_SQL,
  SECONDS_SINCE_OPENED_SQL,
  SUM_INTERVAL_COUNT_DELTA_SQL,
  SUM_INTERVAL_DELTA_SQL,
  isClientKeyCollision,
} from './container-open.sql.js';

@Injectable()
export class ContainerOpenTypeormRepository implements IContainerOpenRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async findByClientKey(clientKey: string): Promise<IContainerOpen | null> {
    const row = await this.opens().findOneBy({ clientKey });
    return row ? this.toOpen(row) : null;
  }

  public async findById(id: string): Promise<IContainerOpen | null> {
    const row = await this.opens().findOneBy({ id });
    return row ? this.toOpen(row) : null;
  }

  public async lockById(id: string): Promise<IContainerOpen | null> {
    const row = await this.opens().findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    return row ? this.toOpen(row) : null;
  }

  public async findLatestActive(inventoryItemId: string): Promise<IContainerOpen | null> {
    const row = await this.opens().findOne({
      where: { inventoryItemId, undoneAt: IsNull() },
      order: { openedAt: 'DESC', id: 'DESC' },
    });
    return row ? this.toOpen(row) : null;
  }

  public async findActiveBefore(open: IContainerOpen): Promise<IContainerOpen | null> {
    const rows: Array<{ id: string }> = await this.txHost.tx.query(FIND_ACTIVE_BEFORE_SQL, [
      open.inventoryItemId,
      open.id,
    ]);
    const found = rows[0];
    return found ? await this.reread(found.id) : null;
  }

  public async insert(open: INewContainerOpen): Promise<IContainerOpen> {
    try {
      const result = await this.opens().insert({
        inventoryItemId: open.inventoryItemId,
        openedBy: open.openedBy,
        openedAt: () => 'statement_timestamp()',
        clientKey: open.clientKey,
        containerSizeSnapshot: open.containerSizeSnapshot,
      });
      return await this.reread(this.insertedId(result.identifiers));
    } catch (error) {
      if (isClientKeyCollision(error)) throw new ContainerOpenKeyTakenError(open.clientKey);
      throw error;
    }
  }

  public async saveMeasure(id: string, measure: ILossMeasure): Promise<IContainerOpen> {
    const row = await this.opens().findOneByOrFail({ id });
    row.usedSincePrevious = measure.used;
    row.missing = measure.missing;
    row.missingPct = measure.pct;
    row.overThreshold = measure.overThreshold;
    row.soldBeyond = measure.soldBeyond;
    await this.opens().save(row);
    return await this.reread(id);
  }

  public async sumIntervalDelta(interval: IOpenInterval): Promise<string> {
    return await this.sumInterval(SUM_INTERVAL_DELTA_SQL, interval);
  }

  public async sumIntervalCountDelta(interval: IOpenInterval): Promise<string> {
    return await this.sumInterval(SUM_INTERVAL_COUNT_DELTA_SQL, interval);
  }

  private async sumInterval(sql: string, interval: IOpenInterval): Promise<string> {
    const rows: Array<{ total: string }> = await this.txHost.tx.query(sql, [
      interval.inventoryItemId,
      interval.previousOpenId,
      interval.currentOpenId,
    ]);
    const total = rows[0];
    if (!total) throw new Error('Interval sum returned no row');
    return total.total;
  }

  public async secondsSinceOpened(id: string): Promise<number> {
    const rows: Array<{ seconds: number }> = await this.txHost.tx.query(SECONDS_SINCE_OPENED_SQL, [id]);
    const found = rows[0];
    if (!found) throw new Error(`Container open ${id} not found`);
    return Number(found.seconds);
  }

  // Plain table (no audit columns), so a direct update is allowed here (NEST-50 covers audited entities).
  public async markUndone(id: string): Promise<IContainerOpen> {
    await this.opens().update({ id }, { undoneAt: () => 'now()' });
    return await this.reread(id);
  }

  private opens(): Repository<ContainerOpenEntity> {
    return this.txHost.tx.getRepository(ContainerOpenEntity);
  }

  private async reread(id: string): Promise<IContainerOpen> {
    return this.toOpen(await this.opens().findOneByOrFail({ id }));
  }

  private insertedId(identifiers: ReadonlyArray<Record<string, unknown>>): string {
    const id = identifiers[0]?.['id'];
    if (typeof id !== 'string') throw new Error('container_open insert returned no id');
    return id;
  }

  private toOpen(row: ContainerOpenEntity): IContainerOpen {
    return {
      id: row.id,
      inventoryItemId: row.inventoryItemId,
      openedBy: row.openedBy,
      openedAt: row.openedAt,
      clientKey: row.clientKey,
      containerSizeSnapshot: row.containerSizeSnapshot,
      usedSincePrevious: row.usedSincePrevious,
      missing: row.missing,
      missingPct: row.missingPct,
      overThreshold: row.overThreshold,
      soldBeyond: row.soldBeyond,
      undoneAt: row.undoneAt,
    };
  }
}
