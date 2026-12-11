import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { readDate } from '../../../../common/persistence/row-values.js';
import { IStockLossRepository } from '../../domain/ports/stock-loss.repository.port.js';
import type {
  IExplanationRow,
  IItemLossQuery,
  ILossItem,
  ILossListQuery,
  ILossOpenRow,
  ILossOverrideRow,
  INewExplanation,
  IStockLossRow,
  IVenueLossRules,
} from '../../domain/stock-loss.types.js';
import { LossExplanationEntity } from './loss-explanation.entity.js';
import {
  LOSS_EXPLANATIONS_SQL,
  LOSS_ITEM_OPENS_SQL,
  LOSS_ITEM_SQL,
  LOSS_LIST_SQL,
  LOSS_COUNT_OVERRIDES_SQL,
  LOSS_OVERRIDES_SQL,
  SUM_EXPLAINED_SQL,
  VENUE_LOSS_RULES_SQL,
} from './stock-loss.sql.js';

@Injectable()
export class StockLossTypeormRepository implements IStockLossRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async readVenueRules(): Promise<IVenueLossRules | null> {
    const rows: IVenueLossRules[] = await this.txHost.tx.query(VENUE_LOSS_RULES_SQL);
    const venue = rows[0];
    if (!venue) return null;
    return { lossThresholdPct: venue.lossThresholdPct, businessDayCutoff: venue.businessDayCutoff };
  }

  public async listLoss(query: ILossListQuery): Promise<IStockLossRow[]> {
    const rows: IStockLossRow[] = await this.txHost.tx.query(LOSS_LIST_SQL, [query.start, query.end, query.flaggedOnly]);
    return rows.map((row) => ({
      inventoryItemId: row.inventoryItemId,
      name: row.name,
      unit: row.unit,
      opens: Number(row.opens),
      used: row.used,
      missing: row.missing,
      explained: row.explained,
      unmetQty: row.unmetQty,
      unaccounted: row.unaccounted,
      unaccountedValue: row.unaccountedValue,
      flagged: row.flagged,
      overThreshold: row.overThreshold,
      soldBeyond: row.soldBeyond,
    }));
  }

  public async findLossItem(inventoryItemId: string): Promise<ILossItem | null> {
    const rows: ILossItem[] = await this.txHost.tx.query(LOSS_ITEM_SQL, [inventoryItemId]);
    const item = rows[0];
    if (!item) return null;
    return {
      id: item.id,
      name: item.name,
      unit: item.unit,
      containerName: item.containerName,
      containerSize: item.containerSize,
    };
  }

  public async listItemOpens(query: IItemLossQuery): Promise<ILossOpenRow[]> {
    const rows: ILossOpenRow[] = await this.txHost.tx.query(LOSS_ITEM_OPENS_SQL, [
      query.inventoryItemId,
      query.start,
      query.end,
    ]);
    return rows.map((row) => ({
      id: row.id,
      openedAt: readDate(row.openedAt),
      openedBy: row.openedBy,
      size: row.size,
      used: row.used,
      missing: row.missing,
      pct: row.pct,
      overThreshold: row.overThreshold,
      soldBeyond: row.soldBeyond,
    }));
  }

  public async listExplanations(openIds: readonly string[]): Promise<IExplanationRow[]> {
    if (openIds.length === 0) return [];
    const rows: IExplanationRow[] = await this.txHost.tx.query(LOSS_EXPLANATIONS_SQL, [[...openIds]]);
    return rows.map((row) => this.toExplanation(row));
  }

  public async listResolvedOverrides(openIds: readonly string[]): Promise<ILossOverrideRow[]> {
    if (openIds.length === 0) return [];
    const rows: ILossOverrideRow[] = await this.txHost.tx.query(LOSS_OVERRIDES_SQL, [[...openIds]]);
    return this.toOverrideRows(rows);
  }

  public async listCountResolvedOverrides(query: IItemLossQuery): Promise<ILossOverrideRow[]> {
    const rows: ILossOverrideRow[] = await this.txHost.tx.query(LOSS_COUNT_OVERRIDES_SQL, [
      query.inventoryItemId,
      query.start,
      query.end,
    ]);
    return this.toOverrideRows(rows);
  }

  private toOverrideRows(rows: readonly ILossOverrideRow[]): ILossOverrideRow[] {
    return rows.map((row) => ({
      id: row.id,
      menuItemId: row.menuItemId,
      claimedQty: row.claimedQty,
      status: row.status,
      unmetQty: row.unmetQty,
      createdAt: readDate(row.createdAt),
    }));
  }

  public async sumExplained(openId: string): Promise<string> {
    const rows: Array<{ total: string }> = await this.txHost.tx.query(SUM_EXPLAINED_SQL, [openId]);
    const found = rows[0];
    if (!found) throw new Error('Explained sum returned no row');
    return found.total;
  }

  public async insertExplanation(row: INewExplanation): Promise<IExplanationRow> {
    const explanations = this.txHost.tx.getRepository(LossExplanationEntity);
    const saved = await explanations.save(
      explanations.create({
        containerOpenId: row.containerOpenId,
        qty: row.qty,
        reason: row.reason,
        note: row.note,
        createdBy: row.createdBy,
      }),
    );
    const stored = await explanations.findOneByOrFail({ id: saved.id });
    return this.toExplanation({
      id: stored.id,
      containerOpenId: stored.containerOpenId,
      qty: stored.qty,
      reason: row.reason,
      note: stored.note,
      createdBy: stored.createdBy,
      createdAt: stored.createdAt,
    });
  }

  private toExplanation(row: IExplanationRow): IExplanationRow {
    return {
      id: row.id,
      containerOpenId: row.containerOpenId,
      qty: row.qty,
      reason: row.reason,
      note: row.note,
      createdBy: row.createdBy,
      createdAt: readDate(row.createdAt),
    };
  }
}
