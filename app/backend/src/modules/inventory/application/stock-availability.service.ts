import { Injectable } from '@nestjs/common';
import {
  IStockAvailabilityRepository,
  type IBlockedVariantIngredient,
} from '../domain/ports/stock-availability.repository.port.js';
import type {
  BlockedIngredient,
  StockChangeSink,
  VariantMenuPair,
} from '../domain/stock-availability.types.js';

/** Derived stock availability and after-commit sink registration (BRIEF-090 P-1, P-4, P-16). */
@Injectable()
export class StockAvailabilityService {
  private changeSink: StockChangeSink | null = null;

  public constructor(private readonly availabilityRepository: IStockAvailabilityRepository) {}

  public registerChangeSink(sink: StockChangeSink): void {
    this.changeSink = sink;
  }

  public async notifyItemChanged(inventoryItemId: string): Promise<void> {
    await this.invokeSink(inventoryItemId);
  }

  /** One unlocked query per call, grouped by variantId (P-4). */
  public async blockedFor(pairs: readonly VariantMenuPair[]): Promise<Map<string, BlockedIngredient[]>> {
    const rows = await this.loadBlockedRows(pairs);
    return this.groupByVariant(rows);
  }

  public async variantsUsing(inventoryItemIds: readonly string[]): Promise<string[]> {
    return await this.availabilityRepository.findVariantIdsUsing(inventoryItemIds);
  }

  private async invokeSink(inventoryItemId: string): Promise<void> {
    if (!this.changeSink) return;
    await this.changeSink(inventoryItemId);
  }

  private async loadBlockedRows(pairs: readonly VariantMenuPair[]): Promise<IBlockedVariantIngredient[]> {
    if (pairs.length === 0) return [];
    return await this.availabilityRepository.findBlockedIngredients(pairs);
  }

  private groupByVariant(rows: readonly IBlockedVariantIngredient[]): Map<string, BlockedIngredient[]> {
    const grouped = new Map<string, BlockedIngredient[]>();
    for (const row of rows) {
      const list = grouped.get(row.variantId) ?? [];
      list.push(this.toBlockedIngredient(row));
      grouped.set(row.variantId, list);
    }
    return grouped;
  }

  private toBlockedIngredient(row: IBlockedVariantIngredient): BlockedIngredient {
    return {
      inventoryItemId: row.inventoryItemId,
      name: row.name,
      containerName: row.containerName,
      containerSize: row.containerSize,
      unit: row.unit,
    };
  }
}
