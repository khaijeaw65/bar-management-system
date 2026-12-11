import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { ReplaceRecipeRequest } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import {
  IRecipeRepository,
  type IRecipe,
  type IRecipeItemState,
  type IRecipeLine,
  type IRecipeLineDetail,
  type IVariantRecipeLineRow,
  type IVariantRecipeDetail,
} from '../domain/ports/recipe.repository.port.js';
import { RecipeVariantNotFoundError } from '../domain/recipe.errors.js';

@Injectable()
export class RecipeService {
  public constructor(private readonly recipeRepository: IRecipeRepository) {}

  // P-4: the unknown-variant FK error is translated here, after the failed transaction has rolled back (TX-3).
  public async replace(variantId: string, request: ReplaceRecipeRequest): Promise<IRecipe> {
    try {
      return await this.replaceLocked(variantId, request.lines);
    } catch (error) {
      throw this.translateUnknownVariant(error);
    }
  }

  /** BRIEF-099 P-2: one entry per variant id, in the given order; a variant without lines gets `lines: []`. */
  public async findForVariants(variantIds: readonly string[]): Promise<IVariantRecipeDetail[]> {
    const lines = await this.recipeRepository.findLineDetails(variantIds);
    return this.groupByVariant(variantIds, lines);
  }

  // P-4 lock order: variant advisory lock → items FOR SHARE in id order → delete + insert in id order.
  @Transactional()
  private async replaceLocked(variantId: string, lines: IRecipeLine[]): Promise<IRecipe> {
    await this.recipeRepository.lockVariant(variantId);
    const currentIds = await this.recipeRepository.currentItemIds(variantId);
    await this.verifyItems(lines, currentIds);
    await this.recipeRepository.replaceLines(variantId, lines);
    return await this.recipeRepository.findRecipe(variantId);
  }

  private groupByVariant(
    variantIds: readonly string[],
    lines: IVariantRecipeLineRow[],
  ): IVariantRecipeDetail[] {
    return variantIds.map((variantId) => ({
      variantId,
      lines: lines.filter((line) => line.variantId === variantId).map((line) => this.toLineDetail(line)),
    }));
  }

  private toLineDetail(line: IRecipeLineDetail): IRecipeLineDetail {
    return {
      inventoryItemId: line.inventoryItemId,
      name: line.name,
      category: line.category,
      unit: line.unit,
      containerName: line.containerName,
      containerSize: line.containerSize,
      quantity: line.quantity,
      isActive: line.isActive,
    };
  }

  private async verifyItems(lines: IRecipeLine[], currentIds: string[]): Promise<void> {
    if (lines.length === 0) return;
    const items = await this.recipeRepository.shareItems(lines.map((line) => line.inventoryItemId));
    if (items.length !== lines.length) throw new DomainException('NOT_FOUND', 'ไม่พบรายการสต็อก', 404);
    this.verifyNoArchivedAdded(items, currentIds);
  }

  // ui.md S2: an archived item already in the recipe keeps its line; only adding one is refused.
  private verifyNoArchivedAdded(items: IRecipeItemState[], currentIds: string[]): void {
    const addedArchived = items.some((item) => !item.isActive && !currentIds.includes(item.id));
    if (!addedArchived) return;
    throw new DomainException('INVENTORY_ITEM_ARCHIVED', 'เพิ่มรายการที่ปิดใช้งานแล้วลงในสูตรไม่ได้', 409);
  }

  private translateUnknownVariant(error: unknown): unknown {
    if (error instanceof RecipeVariantNotFoundError) return new DomainException('NOT_FOUND', 'ไม่พบเมนู', 404);
    return error;
  }
}
