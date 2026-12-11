import { Body, Controller, Param, Put } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { RecipeSchema, ReplaceRecipeRequestSchema, UuidSchema, type Recipe } from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { RecipeService } from '../../application/recipe.service.js';

// P-1: served by InventoryModule, which never imports MenuModule (③ needs menu → inventory; NEST-05).
@ApiTags('inventory')
@Controller('menu/variants')
export class RecipesController {
  public constructor(private readonly recipeService: RecipeService) {}

  @Put(':id/ingredients')
  @RequirePermissions('menu:write')
  @ApiOperation({
    summary: "Replace a menu variant's recipe",
    description:
      `${staffAccess('menu:write')} Replaces every line; safe to repeat; \`{ lines: [] }\` = not tracked. ` +
      'Unknown variant (with ≥ 1 line) or stock item → 404 NOT_FOUND. Adding an archived item → 409 INVENTORY_ITEM_ARCHIVED; ' +
      'an archived item already in the recipe keeps its line. Lines come back ordered by inventoryItemId.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ReplaceRecipeRequestSchema) })
  @ApiEnvelopedOk(RecipeSchema)
  public async replace(@Param('id') id: string, @Body() body: unknown): Promise<Recipe> {
    const parsed = ReplaceRecipeRequestSchema.parse(body);
    const recipe = await this.recipeService.replace(requireUuid(id, 'ไม่พบเมนู'), parsed);
    return {
      variantId: recipe.variantId,
      lines: recipe.lines.map((line) => ({ inventoryItemId: line.inventoryItemId, quantity: line.quantity })),
    };
  }
}
