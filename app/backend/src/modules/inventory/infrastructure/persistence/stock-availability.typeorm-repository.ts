import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { In, IsNull, type Repository } from 'typeorm';
import {
  IStockAvailabilityRepository,
  type IBlockedVariantIngredient,
  type IInventoryMenuPair,
  type INewStockOverride,
  type IStockOverrideRecord,
} from '../../domain/ports/stock-availability.repository.port.js';
import type { OverrideResolution, VariantMenuPair } from '../../domain/stock-availability.types.js';
import type { IOverrideSettlement, IOverrideToSettle } from '../../domain/stock-count.types.js';
import { MenuVariantIngredientEntity } from './menu-variant-ingredient.entity.js';
import { StockOverrideEntity } from './stock-override.entity.js';
import {
  CLEAR_OPEN_OVERRIDES_SQL,
  FIND_BLOCKED_INGREDIENTS_SQL,
  FIND_OPEN_OVERRIDES_OF_ITEMS_SQL,
  MAX_OVERRIDES_TO_SETTLE,
  FIND_OPEN_OVERRIDES_FOR_PAIRS_SQL,
  MARK_OVERRIDES_MET_SQL,
  MARK_OVERRIDES_UNMET_SQL,
  REOPEN_OVERRIDES_SQL,
  SETTLE_OVERRIDES_AT_COUNT_SQL,
} from './stock-availability.sql.js';

@Injectable()
export class StockAvailabilityTypeormRepository implements IStockAvailabilityRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async findBlockedIngredients(pairs: readonly VariantMenuPair[]): Promise<IBlockedVariantIngredient[]> {
    if (pairs.length === 0) return [];
    const variantIds = pairs.map((pair) => pair.variantId);
    const menuItemIds = pairs.map((pair) => pair.menuItemId);
    const rows: IBlockedVariantIngredient[] = await this.txHost.tx.query(FIND_BLOCKED_INGREDIENTS_SQL, [
      variantIds,
      menuItemIds,
    ]);
    return rows.map((row) => ({
      variantId: row.variantId,
      inventoryItemId: row.inventoryItemId,
      name: row.name,
      containerName: row.containerName,
      containerSize: row.containerSize,
      unit: row.unit,
    }));
  }

  public async findVariantIdsUsing(inventoryItemIds: readonly string[]): Promise<string[]> {
    if (inventoryItemIds.length === 0) return [];
    const rows = await this.txHost.tx
      .getRepository(MenuVariantIngredientEntity)
      .find({ select: { menuItemVariantId: true }, where: { inventoryItemId: In([...inventoryItemIds]) } });
    return [...new Set(rows.map((row) => row.menuItemVariantId))].sort();
  }

  public async findUnclearedOverridesForItems(inventoryItemIds: readonly string[]): Promise<IStockOverrideRecord[]> {
    if (inventoryItemIds.length === 0) return [];
    const rows = await this.overrides().find({
      where: { inventoryItemId: In([...inventoryItemIds]), clearedAt: IsNull() },
      order: { inventoryItemId: 'ASC', createdAt: 'ASC' },
    });
    return rows.map((row) => this.toRecord(row));
  }

  public async findOpenOverridesForPairs(pairs: readonly IInventoryMenuPair[]): Promise<IInventoryMenuPair[]> {
    if (pairs.length === 0) return [];
    const itemIds = pairs.map((pair) => pair.inventoryItemId);
    const menuItemIds = pairs.map((pair) => pair.menuItemId);
    const rows: IInventoryMenuPair[] = await this.txHost.tx.query(FIND_OPEN_OVERRIDES_FOR_PAIRS_SQL, [
      itemIds,
      menuItemIds,
    ]);
    return rows.map((row) => ({
      inventoryItemId: row.inventoryItemId,
      menuItemId: row.menuItemId,
    }));
  }

  public async insertOverrides(rows: readonly INewStockOverride[]): Promise<void> {
    if (rows.length === 0) return;
    await this.overrides().insert(
      rows.map((row) => ({
        inventoryItemId: row.inventoryItemId,
        menuItemId: row.menuItemId,
        staffId: row.staffId,
        systemQty: row.systemQty,
        claimedQty: row.claimedQty,
        status: 'open' as const,
      })),
    );
  }

  public async clearOpenOverrides(inventoryItemIds: readonly string[]): Promise<void> {
    if (inventoryItemIds.length === 0) return;
    await this.txHost.tx.query(CLEAR_OPEN_OVERRIDES_SQL, [[...inventoryItemIds]]);
  }

  public async resolveOpenOverrides(resolution: OverrideResolution): Promise<void> {
    if (resolution.unmetMissing === null) {
      await this.txHost.tx.query(MARK_OVERRIDES_MET_SQL, [resolution.inventoryItemId, resolution.openId]);
      return;
    }
    await this.txHost.tx.query(MARK_OVERRIDES_UNMET_SQL, [
      resolution.inventoryItemId,
      resolution.openId,
      resolution.unmetMissing,
    ]);
  }

  public async reopenOverridesResolvedBy(openId: string): Promise<void> {
    await this.txHost.tx.query(REOPEN_OVERRIDES_SQL, [openId]);
  }

  public async findOpenOverridesOfItems(inventoryItemIds: readonly string[]): Promise<IOverrideToSettle[]> {
    if (inventoryItemIds.length === 0) return [];
    const rows: IOverrideToSettle[] = await this.txHost.tx.query(FIND_OPEN_OVERRIDES_OF_ITEMS_SQL, [
      [...inventoryItemIds],
    ]);
    if (rows.length > MAX_OVERRIDES_TO_SETTLE) {
      throw new Error(`More than ${MAX_OVERRIDES_TO_SETTLE} open overrides to settle at one count`);
    }
    return rows.map((row) => ({
      id: row.id,
      inventoryItemId: row.inventoryItemId,
      claimedQty: row.claimedQty,
      systemQty: row.systemQty,
    }));
  }

  public async settleOverridesAtCount(countId: string, settlements: readonly IOverrideSettlement[]): Promise<void> {
    if (settlements.length === 0) return;
    await this.txHost.tx.query(SETTLE_OVERRIDES_AT_COUNT_SQL, [
      countId,
      settlements.map((row) => row.id),
      settlements.map((row) => row.status),
      settlements.map((row) => row.unmetQty),
    ]);
  }

  private overrides(): Repository<StockOverrideEntity> {
    return this.txHost.tx.getRepository(StockOverrideEntity);
  }

  private toRecord(row: StockOverrideEntity): IStockOverrideRecord {
    return {
      id: row.id,
      inventoryItemId: row.inventoryItemId,
      menuItemId: row.menuItemId,
      systemQty: row.systemQty,
      claimedQty: row.claimedQty,
      createdAt: row.createdAt,
    };
  }
}
