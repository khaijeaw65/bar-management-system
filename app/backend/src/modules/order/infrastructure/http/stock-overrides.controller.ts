import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateStockOverrideRequestSchema,
  StockOverrideListSchema,
  type StockOverrideList,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { StockOverrideService } from '../../application/stock-override.service.js';

// P-10: lives in OrderModule next to MenuAvailabilityController so override and 86 share the menu -> stock lock order.
@ApiTags('inventory')
@Controller('inventory/overrides')
export class StockOverridesController {
  public constructor(private readonly stockOverrideService: StockOverrideService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('menu:toggle_availability')
  @ApiOperation({
    summary: 'Override derived out-of-stock ("ยังมีของ") for a menu item',
    description:
      `${staffAccess('menu:toggle_availability')} Creates one open stock_override at ≤ 0 ` +
      'for each auto-86-tracked ingredient of this menu item that has no uncleared claim (DR-056). Optional claimedQty (base units > 0) is accepted only when exactly one ingredient blocks the item ' +
      '(otherwise 400 VALIDATION_ERROR). Unknown menuItemId → 404 NOT_FOUND. Repeats and non-blocked items return 200.',
  })
  @ApiBody({ schema: zodToOpenApi(CreateStockOverrideRequestSchema) })
  @ApiEnvelopedOk(StockOverrideListSchema)
  public async create(
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<StockOverrideList> {
    const parsed = CreateStockOverrideRequestSchema.parse(body);
    return await this.stockOverrideService.create(parsed, user.sub);
  }
}
