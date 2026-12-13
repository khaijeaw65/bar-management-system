import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { InventoryItemListQuery } from '@bar/contracts';
import type { Repository } from 'typeorm';
import { StockItemNameTakenError } from '../../domain/stock-item.errors.js';
import type {
  IOpeningTransaction,
  ISinceOpen,
  IStockItem,
  IStockItemFields,
  IStockOpening,
} from '../../domain/stock-item.types.js';
import { IStockItemRepository } from '../../domain/ports/stock-item.repository.port.js';
import { stockStatusOf } from '../../domain/stock-status.js';
import { InventoryItemEntity } from './inventory-item.entity.js';
import { InventoryTransactionEntity } from './inventory-transaction.entity.js';
import { MenuVariantIngredientEntity } from './menu-variant-ingredient.entity.js';
import { containsPattern, isNameCollision, LIST_LIMIT, LOW_OR_OUT, SINCE_OPEN_SQL } from './stock-item.sql.js';

@Injectable()
export class StockItemTypeormRepository implements IStockItemRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async insert(fields: IStockItemFields, opening: IStockOpening | null): Promise<IStockItem> {
    const row = this.items().create({
      // P-1: no opening → the item starts empty with no cost yet.
      quantityOnHand: opening ? opening.quantity : '0',
      averageCost: opening ? opening.unitCost : null,
      isActive: true,
    });
    this.applyFields(row, fields);
    const saved = await this.saveNamed(row);
    return await this.reread(saved.id);
  }

  public async insertOpeningTransaction(input: IOpeningTransaction): Promise<void> {
    await this.txHost.tx.getRepository(InventoryTransactionEntity).insert({
      inventoryItemId: input.inventoryItemId,
      txType: 'opening',
      deltaQuantity: input.quantity,
      unitCostSnapshot: input.unitCost,
      createdBy: input.actorId,
    });
  }

  public async lockById(id: string): Promise<IStockItem | null> {
    const row = await this.items().findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    return row ? this.toStockItem(row) : null;
  }

  public async update(id: string, fields: IStockItemFields): Promise<IStockItem> {
    const row = await this.items().findOneOrFail({ where: { id } });
    this.applyFields(row, fields);
    await this.saveNamed(row);
    return await this.reread(id);
  }

  public async archive(id: string): Promise<IStockItem> {
    const row = await this.items().findOneOrFail({ where: { id } });
    row.isActive = false;
    await this.items().save(row);
    return await this.reread(id);
  }

  public async saveDefaultSupplier(id: string, supplierId: string): Promise<void> {
    const row = await this.items().findOneOrFail({ where: { id } });
    row.defaultSupplierId = supplierId;
    await this.items().save(row);
  }

  public async isUsedInRecipe(id: string): Promise<boolean> {
    return await this.txHost.tx.getRepository(MenuVariantIngredientEntity).exists({ where: { inventoryItemId: id } });
  }

  public async list(query: InventoryItemListQuery): Promise<IStockItem[]> {
    const builder = this.items().createQueryBuilder('item').where('item.isActive = TRUE');
    if (query.category) builder.andWhere('item.category = :category', { category: query.category });
    if (query.status === 'low') builder.andWhere(LOW_OR_OUT);
    if (query.q) builder.andWhere('item.name ILIKE :pattern', { pattern: containsPattern(query.q) });
    const rows = await builder.orderBy('LOWER(item.name)').addOrderBy('item.id').limit(LIST_LIMIT).getMany();
    return rows.map((row) => this.toStockItem(row));
  }

  public async sinceOpenFor(itemIds: string[]): Promise<Map<string, ISinceOpen>> {
    if (itemIds.length === 0) return new Map();
    const rows: Array<{ itemId: string; used: string; size: string }> = await this.txHost.tx.query(SINCE_OPEN_SQL, [itemIds]);
    return new Map(rows.map((row) => [row.itemId, { used: row.used, size: row.size }]));
  }

  private items(): Repository<InventoryItemEntity> {
    return this.txHost.tx.getRepository(InventoryItemEntity);
  }

  private async saveNamed(row: InventoryItemEntity): Promise<InventoryItemEntity> {
    try {
      return await this.items().save(row);
    } catch (error) {
      if (isNameCollision(error)) throw new StockItemNameTakenError();
      throw error;
    }
  }

  // P-6: the stored row, so decimals carry the DB scale and updatedAt is the trigger's value.
  private async reread(id: string): Promise<IStockItem> {
    return this.toStockItem(await this.items().findOneOrFail({ where: { id } }));
  }

  private applyFields(row: InventoryItemEntity, fields: IStockItemFields): void {
    row.name = fields.name;
    row.category = fields.category;
    row.unit = fields.unit;
    row.containerName = fields.containerName;
    row.containerSize = fields.containerSize;
    row.lowStockThreshold = fields.lowStockThreshold;
    row.auto86Enabled = fields.auto86Enabled;
    row.purchaseUnit = fields.purchaseUnit;
    row.unitsPerPurchase = fields.unitsPerPurchase;
  }

  private toStockItem(row: InventoryItemEntity): IStockItem {
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      unit: row.unit,
      containerName: row.containerName,
      containerSize: row.containerSize,
      quantityOnHand: row.quantityOnHand,
      lowStockThreshold: row.lowStockThreshold,
      auto86Enabled: row.auto86Enabled,
      purchaseUnit: row.purchaseUnit,
      unitsPerPurchase: row.unitsPerPurchase,
      averageCost: row.averageCost,
      isActive: row.isActive,
      status: stockStatusOf(row),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
