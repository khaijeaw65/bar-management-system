import { Injectable } from '@nestjs/common';
import type { MenuItemRecipes } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { RecipeService } from '../../inventory/application/recipe.service.js';
import { MenuCatalogRepository } from '../domain/menu-catalog.repository.js';
import type { MenuItemRecord } from '../domain/menu.types.js';

/**
 * BRIEF-099 P-1 / P-2: the recipe lines of one menu item's active variants. Lives in menu so inventory never
 * reads menu tables (NEST-94); its own class keeps MenuWriteService at its injection limit (NEST-71).
 */
@Injectable()
export class MenuRecipeQuery {
  public constructor(
    private readonly menuCatalogRepository: MenuCatalogRepository,
    private readonly recipeService: RecipeService,
  ) {}

  public async findByMenuItem(menuItemId: string): Promise<MenuItemRecipes> {
    const item = await this.getItem(menuItemId);
    const variantIds = this.activeVariantIds(item);
    const variants = await this.recipeService.findForVariants(variantIds);
    return this.toResponse(item.id, variants);
  }

  private async getItem(menuItemId: string): Promise<MenuItemRecord> {
    const item = await this.menuCatalogRepository.findItem(menuItemId);
    if (!item) throw new DomainException('NOT_FOUND', 'ไม่พบเมนู', 404);
    return item;
  }

  // A switched-off variant is a dropped option (BRIEF-038): its old lines stay in the table but are not shown.
  private activeVariantIds(item: MenuItemRecord): string[] {
    return item.variants
      .filter((variant) => variant.isAvailable)
      .map((variant) => variant.id)
      .sort();
  }

  private toResponse(menuItemId: string, variants: MenuItemRecipes['variants']): MenuItemRecipes {
    return { menuItemId, variants };
  }
}
