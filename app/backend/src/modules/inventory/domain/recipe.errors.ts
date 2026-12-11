export class RecipeVariantNotFoundError extends Error {
  public constructor(message = 'The menu variant of this recipe does not exist') {
    super(message);
    this.name = 'RecipeVariantNotFoundError';
  }
}
