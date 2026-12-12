import type { InvCategory, InventoryUnit } from '@bar/contracts';

/** One recipe line; quantity is a decimal string in the item's base unit. */
export interface IRecipeLine {
  inventoryItemId: string;
  quantity: string;
}

export interface IRecipe {
  variantId: string;
  lines: IRecipeLine[];
}

/** A recipe line joined to its stock item (BRIEF-099 P-2). Quantities at DB scale; no cost (DR-048 A1). */
export interface IRecipeLineDetail {
  inventoryItemId: string;
  name: string;
  category: InvCategory;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
  quantity: string;
  isActive: boolean;
}

/** One row of the joined read: a line detail plus the variant it belongs to. */
export interface IVariantRecipeLineRow extends IRecipeLineDetail {
  variantId: string;
}

export interface IVariantRecipeDetail {
  variantId: string;
  lines: IRecipeLineDetail[];
}

export interface IRecipeItemState {
  id: string;
  isActive: boolean;
}

/**
 * Recipe lines of a menu variant (BRIEF-087 P-4). Owned by inventory — NEST-94 exception (BRIEF-085 P-14).
 * Every method runs inside the caller's transaction.
 */
export abstract class IRecipeRepository {
  /** Serialises replaces of one variant until the transaction ends. */
  public abstract lockVariant(variantId: string): Promise<void>;
  public abstract currentItemIds(variantId: string): Promise<string[]>;
  /** `FOR SHARE` in id order, so an archive or edit of these items waits for the replace. Missing ids are left out. */
  public abstract shareItems(itemIds: string[]): Promise<IRecipeItemState[]>;
  /**
   * Hard-deletes the old lines and inserts the new ones in item id order (P-11).
   * An unknown variant throws RecipeVariantNotFoundError.
   */
  public abstract replaceLines(variantId: string, lines: IRecipeLine[]): Promise<void>;
  /** Lines ordered by inventory item id, quantities at DB scale. */
  public abstract findRecipe(variantId: string): Promise<IRecipe>;
  /** Lines of these variants joined to inventory_item, by item name then id; variants without lines are left out. */
  public abstract findLineDetails(variantIds: readonly string[]): Promise<IVariantRecipeLineRow[]>;
}
