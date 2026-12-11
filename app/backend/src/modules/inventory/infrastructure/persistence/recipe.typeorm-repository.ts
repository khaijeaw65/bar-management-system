import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { In, type Repository } from 'typeorm';
import {
  IRecipeRepository,
  type IRecipe,
  type IRecipeItemState,
  type IRecipeLine,
  type IVariantRecipeLineRow,
} from '../../domain/ports/recipe.repository.port.js';
import { RecipeVariantNotFoundError } from '../../domain/recipe.errors.js';
import { InventoryItemEntity } from './inventory-item.entity.js';
import { MenuVariantIngredientEntity } from './menu-variant-ingredient.entity.js';
import { FIND_RECIPE_DETAILS_SQL, isUnknownVariant, LOCK_RECIPE_SQL } from './recipe.sql.js';

@Injectable()
export class RecipeTypeormRepository implements IRecipeRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async lockVariant(variantId: string): Promise<void> {
    await this.txHost.tx.query(LOCK_RECIPE_SQL, [variantId]);
  }

  public async currentItemIds(variantId: string): Promise<string[]> {
    const rows = await this.ingredients().find({ where: { menuItemVariantId: variantId }, select: { inventoryItemId: true } });
    return rows.map((row) => row.inventoryItemId);
  }

  // P-4 step 2: FOR SHARE (pessimistic_read) in id order — the deduction takes FOR UPDATE in the same order, so no cycle.
  public async shareItems(itemIds: string[]): Promise<IRecipeItemState[]> {
    const rows = await this.txHost.tx.getRepository(InventoryItemEntity).find({
      select: { id: true, isActive: true },
      where: { id: In(itemIds) },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_read' },
    });
    return rows.map((row) => ({ id: row.id, isActive: row.isActive }));
  }

  public async replaceLines(variantId: string, lines: IRecipeLine[]): Promise<void> {
    // P-11: hard delete — the table has no deleted_at; what past orders took lives on in their usage rows.
    await this.ingredients().delete({ menuItemVariantId: variantId });
    if (lines.length === 0) return;
    try {
      await this.ingredients().insert(this.toRows(variantId, lines));
    } catch (error) {
      if (isUnknownVariant(error)) throw new RecipeVariantNotFoundError();
      throw error;
    }
  }

  public async findRecipe(variantId: string): Promise<IRecipe> {
    const rows = await this.ingredients().find({
      where: { menuItemVariantId: variantId },
      order: { inventoryItemId: 'ASC' },
    });
    return {
      variantId,
      lines: rows.map((row) => ({ inventoryItemId: row.inventoryItemId, quantity: row.quantityUsed })),
    };
  }

  public async findLineDetails(variantIds: readonly string[]): Promise<IVariantRecipeLineRow[]> {
    if (variantIds.length === 0) return [];
    const rows: IVariantRecipeLineRow[] = await this.txHost.tx.query(FIND_RECIPE_DETAILS_SQL, [
      [...variantIds],
    ]);
    return rows.map((row) => ({
      variantId: row.variantId,
      inventoryItemId: row.inventoryItemId,
      name: row.name,
      category: row.category,
      unit: row.unit,
      containerName: row.containerName,
      containerSize: row.containerSize,
      quantity: row.quantity,
      isActive: row.isActive,
    }));
  }

  private ingredients(): Repository<MenuVariantIngredientEntity> {
    return this.txHost.tx.getRepository(MenuVariantIngredientEntity);
  }

  private toRows(variantId: string, lines: IRecipeLine[]): Array<Partial<MenuVariantIngredientEntity>> {
    return [...lines]
      .sort((a, b) => (a.inventoryItemId < b.inventoryItemId ? -1 : 1))
      .map((line) => ({ menuItemVariantId: variantId, inventoryItemId: line.inventoryItemId, quantityUsed: line.quantity }));
  }
}
