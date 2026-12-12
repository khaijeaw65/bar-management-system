import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  CheckStockOverrideSchema,
  StockOverrideQuerySchema,
  StockOverrideRowListSchema,
  StockOverrideRowSchema,
  UuidSchema,
  type StockOverrideRow,
  type StockOverrideRowList,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { blankToNull, requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedOk, ApiStandardErrors } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { StockOverrideReviewService } from '../../application/stock-override-review.service.js';

// BRIEF-108 P-2: same route prefix as order/…/stock-overrides.controller.ts, which keeps POST / (the claim itself).
@ApiTags('inventory')
@ApiStandardErrors()
@Controller('inventory/overrides')
export class StockOverrideReviewController {
  public constructor(private readonly reviewService: StockOverrideReviewService) {}

  @Get()
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'List "ยังมีของ" claims for review',
    description:
      `${staffAccess('inventory:manage')} Newest first (created_at desc, id desc), the newest 200, no cursor. ` +
      'unmetValue = unmetQty × average cost (2 dp, no cost = 0.00); resolvedAt = the resolving open or count time.',
  })
  @ApiQuery({ name: 'status', required: false, schema: zodToOpenApi(StockOverrideQuerySchema.shape.status) })
  @ApiEnvelopedOk(StockOverrideRowListSchema)
  public async list(@Query() query: unknown): Promise<StockOverrideRowList> {
    const parsed = StockOverrideQuerySchema.parse(query);
    return await this.reviewService.list(parsed.status ?? null);
  }

  @Post(':id/check')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Mark a "ยังมีของ" claim as checked',
    description:
      `${staffAccess('inventory:manage')} Stamps the caller, now and the note (trimmed, ≤ 500, blank = none). ` +
      'Already checked → 200 with the stored row unchanged · unknown or non-uuid id → 404 NOT_FOUND.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(CheckStockOverrideSchema) })
  @ApiEnvelopedOk(StockOverrideRowSchema)
  public async check(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<StockOverrideRow> {
    const overrideId = requireUuid(id, 'ไม่พบรายการนี้');
    const parsed = CheckStockOverrideSchema.parse(body);
    return await this.reviewService.check({ overrideId, staffId: user.sub, note: blankToNull(parsed.note) });
  }
}
