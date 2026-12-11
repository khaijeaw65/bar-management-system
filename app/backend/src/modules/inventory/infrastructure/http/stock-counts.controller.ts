import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  PutStockCountSchema,
  StockCountCurrentSchema,
  StockCountDraftSchema,
  StockCountResultSchema,
  StockCountVarianceSchema,
  UuidSchema,
  type StockCountCurrent,
  type StockCountDraft,
  type StockCountResult,
  type StockCountVariance,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedOk, ApiStandardErrors } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { StockCountService } from '../../application/stock-count.service.js';

// BRIEF-096: one open count at a time (draft or submitted); no discard route (Field, 2026-12-11).
@ApiTags('inventory')
@ApiStandardErrors()
@Controller('inventory/counts')
export class StockCountsController {
  public constructor(private readonly stockCountService: StockCountService) {}

  @Put('current')
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Save the blind count draft',
    description:
      `${staffAccess('inventory:manage')} Replaces the draft's whole line set (null = left blank) and creates the ` +
      'draft when there is no current count. Never returns a system quantity. At most 500 lines, each item once; ' +
      'an unknown, archived or category C item → 400 VALIDATION_ERROR · a submitted count waiting for confirm → ' +
      '409 CONFLICT.',
  })
  @ApiBody({ schema: zodToOpenApi(PutStockCountSchema) })
  @ApiEnvelopedOk(StockCountDraftSchema)
  public async putDraft(@Body() body: unknown, @CurrentUser() user: CurrentUserPayload): Promise<StockCountDraft> {
    const parsed = PutStockCountSchema.parse(body);
    return await this.stockCountService.putDraft(user.sub, parsed.lines);
  }

  @Get('current')
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Read the current count',
    description:
      `${staffAccess('inventory:manage')} The draft (blind), the submitted variance, or null when no count is open.`,
  })
  @ApiEnvelopedOk(StockCountCurrentSchema)
  public async current(): Promise<StockCountCurrent> {
    return await this.stockCountService.current();
  }

  @Post('current/submit')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Submit the count and see the variance',
    description:
      `${staffAccess('inventory:manage')} Freezes the system quantity of every counted line (blank lines are ` +
      'skipped) and returns the difference in quantity and baht at the current average cost. Submitting again ' +
      'returns the same variance. No current count → 404 · every line blank, or a counted item now archived or ' +
      'category C → 400 VALIDATION_ERROR (the count stays a draft).',
  })
  @ApiEnvelopedOk(StockCountVarianceSchema)
  public async submit(): Promise<StockCountVariance> {
    return await this.stockCountService.submit();
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Confirm the count and correct stock',
    description:
      `${staffAccess('inventory:manage')} Applies counted − system (frozen at submit) as one \`count\` row per ` +
      'line with a difference, and settles open "ยังมีของ" claims on the counted items. Safe to repeat: a ' +
      'confirmed count returns its stored result. Lines whose item was archived or turned category C are skipped. ' +
      'A draft → 409 INVALID_STATE_TRANSITION · unknown → 404.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(StockCountResultSchema)
  public async confirm(@Param('id') id: string, @CurrentUser() user: CurrentUserPayload): Promise<StockCountResult> {
    return await this.stockCountService.confirm(requireUuid(id, 'ไม่พบการนับสต็อก'), user.sub);
  }
}
