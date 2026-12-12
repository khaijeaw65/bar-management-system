import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { In, LessThan, MoreThan, type Repository } from 'typeorm';
import {
  IStockLedgerRepository,
  type ILedgerEntry,
  type ILedgerItem,
  type ILedgerRow,
  type IRecipeUse,
  type IUsageRow,
} from '../../domain/ports/stock-ledger.repository.port.js';
import { InventoryItemEntity } from './inventory-item.entity.js';
import { InventoryTransactionEntity } from './inventory-transaction.entity.js';
import { MenuVariantIngredientEntity } from './menu-variant-ingredient.entity.js';
import { lockItemsQuery } from './stock-ledger.query.js';

const ORDER_ITEM = 'order_item';
const CONTAINER_OPEN = 'container_open';
const MANUAL = 'manual';
const STOCK_RECEIPT = 'stock_receipt';

@Injectable()
export class StockLedgerTypeormRepository implements IStockLedgerRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async recipeUsesFor(variantIds: string[]): Promise<IRecipeUse[]> {
    const rows = await this.txHost.tx
      .getRepository(MenuVariantIngredientEntity)
      .find({ where: { menuItemVariantId: In(variantIds) }, order: { inventoryItemId: 'ASC' } });
    return rows.map((row) => ({
      variantId: row.menuItemVariantId,
      inventoryItemId: row.inventoryItemId,
      quantity: row.quantityUsed,
    }));
  }

  // P-9: write lock in id order, taken after every order / ticket / visit lock of the transaction.
  public async lockItems(itemIds: string[]): Promise<ILedgerItem[]> {
    const rows = await this.items().find(lockItemsQuery(itemIds));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      isActive: row.isActive,
      auto86Enabled: row.auto86Enabled,
      quantityOnHand: row.quantityOnHand,
      lowStockThreshold: row.lowStockThreshold,
      averageCost: row.averageCost,
    }));
  }

  public async saveOnHand(updates: Array<{ id: string; quantityOnHand: string }>): Promise<void> {
    const rows = await this.items().findBy({ id: In(updates.map((update) => update.id)) });
    if (rows.length !== updates.length) throw new Error(`Stock items missing: ${updates.length - rows.length}`);
    for (const row of rows) row.quantityOnHand = this.newQuantityOf(updates, row.id);
    await this.items().save(rows);
  }

  public async saveAverageCost(updates: Array<{ id: string; averageCost: string }>): Promise<void> {
    if (updates.length === 0) return;
    const rows = await this.items().findBy({ id: In(updates.map((update) => update.id)) });
    if (rows.length !== updates.length) throw new Error(`Stock items missing: ${updates.length - rows.length}`);
    for (const row of rows) row.averageCost = this.newAverageCostOf(updates, row.id);
    await this.items().save(rows);
  }

  public async insertEntries(entries: ILedgerEntry[]): Promise<void> {
    await this.ledger().insert(
      entries.map((entry) => ({
        inventoryItemId: entry.inventoryItemId,
        txType: entry.txType,
        deltaQuantity: entry.deltaQuantity,
        reason: entry.reason,
        unitCostSnapshot: entry.unitCostSnapshot,
        referenceType: entry.referenceType,
        referenceId: entry.referenceId,
        notes: entry.notes,
        createdBy: entry.createdBy,
        // P-2: the statement's time, so a row counts before an open exactly when it committed before the open's lock.
        createdAt: () => 'statement_timestamp()',
      })),
    );
  }

  public async findOpenLoss(openId: string): Promise<ILedgerRow | null> {
    const row = await this.ledger().findOne({
      where: { txType: 'loss', referenceType: CONTAINER_OPEN, referenceId: openId, deltaQuantity: LessThan('0') },
    });
    return row ? this.toLedgerRow(row) : null;
  }

  public async findManualAdjustment(clientKey: string): Promise<ILedgerRow | null> {
    const row = await this.ledger().findOne({
      where: { txType: 'adjustment', referenceType: MANUAL, referenceId: clientKey },
    });
    return row ? this.toLedgerRow(row) : null;
  }

  public async usageRowsFor(orderItemIds: string[]): Promise<IUsageRow[]> {
    const rows = await this.ledger().find({
      where: { txType: 'usage', referenceType: ORDER_ITEM, referenceId: In(orderItemIds), deltaQuantity: LessThan('0') },
      order: { inventoryItemId: 'ASC', id: 'ASC' },
    });
    return rows.map((row) => ({
      inventoryItemId: row.inventoryItemId,
      orderItemId: this.referenceOf(row),
      deltaQuantity: row.deltaQuantity,
      unitCostSnapshot: row.unitCostSnapshot,
    }));
  }

  public async answeredLineIds(orderItemIds: string[]): Promise<Set<string>> {
    const rows = await this.ledger().find({
      select: { id: true, referenceId: true },
      where: { txType: In(['cancel', 'waste']), referenceType: ORDER_ITEM, referenceId: In(orderItemIds) },
    });
    return new Set(rows.map((row) => this.referenceOf(row)));
  }

  public async purchaseRowsFor(receiptId: string): Promise<ILedgerRow[]> {
    const rows = await this.ledger().find({
      where: {
        txType: 'purchase',
        referenceType: STOCK_RECEIPT,
        referenceId: receiptId,
        deltaQuantity: MoreThan('0'),
      },
      order: { inventoryItemId: 'ASC', id: 'ASC' },
    });
    return rows.map((row) => this.toLedgerRow(row));
  }

  private items(): Repository<InventoryItemEntity> {
    return this.txHost.tx.getRepository(InventoryItemEntity);
  }

  private ledger(): Repository<InventoryTransactionEntity> {
    return this.txHost.tx.getRepository(InventoryTransactionEntity);
  }

  private newQuantityOf(updates: Array<{ id: string; quantityOnHand: string }>, id: string): string {
    const update = updates.find((candidate) => candidate.id === id);
    if (!update) throw new Error(`No new quantity for stock item ${id}`);
    return update.quantityOnHand;
  }

  private newAverageCostOf(updates: Array<{ id: string; averageCost: string }>, id: string): string {
    const update = updates.find((candidate) => candidate.id === id);
    if (!update) throw new Error(`No new average cost for stock item ${id}`);
    return update.averageCost;
  }

  private toLedgerRow(row: InventoryTransactionEntity): ILedgerRow {
    return {
      id: row.id,
      inventoryItemId: row.inventoryItemId,
      deltaQuantity: row.deltaQuantity,
      unitCostSnapshot: row.unitCostSnapshot,
    };
  }

  private referenceOf(row: InventoryTransactionEntity): string {
    if (row.referenceId === null) throw new Error(`Ledger row ${row.id} has no order line`);
    return row.referenceId;
  }
}
