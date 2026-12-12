import { Body, Controller, Logger, Param, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CreateStockAdjustmentSchema,
  StockAdjustmentResultSchema,
  UuidSchema,
  type CreateStockAdjustment,
  type StockAdjustmentResult,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { blankToNull, requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { IdempotencyService } from '../../../../common/idempotency/idempotency.service.js';
import { requestHash } from '../../../../common/idempotency/request-hash.js';
import { ApiEnvelopedCreated, ApiStandardErrors } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { StockAdjustmentService } from '../../application/stock-adjustment.service.js';

const SCOPE = 'inventory-adjustment';

@ApiTags('inventory')
@ApiStandardErrors()
@Controller('inventory/items')
export class StockAdjustmentsController {
  private readonly logger = new Logger(StockAdjustmentsController.name);

  public constructor(
    private readonly stockAdjustmentService: StockAdjustmentService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post(':id/adjustments')
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Adjust stock with a reason',
    description:
      `${staffAccess('inventory:manage')} One \`adjustment\` row (+qty for in, −qty for out) at the current average ` +
      'cost. clientKey makes a repeat of one form return the same result; the same clientKey with another item, ' +
      'direction or qty → 409 IDEMPOTENCY_KEY_REUSED. Reason `other` needs a note. Category C → 400; archived → 409.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(CreateStockAdjustmentSchema) })
  @ApiEnvelopedCreated(StockAdjustmentResultSchema)
  public async adjust(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<StockAdjustmentResult> {
    const itemId = requireUuid(id, 'ไม่พบรายการสต็อก');
    const parsed = CreateStockAdjustmentSchema.parse(body);
    const hash = requestHash({ itemId, ...parsed });
    const gate = await this.idempotency.begin<StockAdjustmentResult>({ scope: SCOPE, key: parsed.clientKey, hash });
    if (gate.kind === 'replay') return gate.body;
    return await this.adjustNew({ itemId, parsed, staffId: user.sub }, hash);
  }

  private async adjustNew(
    input: { itemId: string; parsed: CreateStockAdjustment; staffId: string },
    hash: string,
  ): Promise<StockAdjustmentResult> {
    const result = await this.runOrCancel(input);
    await this.finishQuietly(input.parsed.clientKey, hash, result);
    return result;
  }

  private async runOrCancel(input: {
    itemId: string;
    parsed: CreateStockAdjustment;
    staffId: string;
  }): Promise<StockAdjustmentResult> {
    try {
      return await this.stockAdjustmentService.adjust({
        inventoryItemId: input.itemId,
        direction: input.parsed.direction,
        qty: input.parsed.qty,
        reason: input.parsed.reason,
        note: blankToNull(input.parsed.note),
        clientKey: input.parsed.clientKey,
        staffId: input.staffId,
      });
    } catch (error) {
      await this.idempotency.cancel(SCOPE, input.parsed.clientKey);
      throw error;
    }
  }

  // P-8: once the DB has committed, a failed finish is logged, never cancelled.
  private async finishQuietly(key: string, hash: string, body: StockAdjustmentResult): Promise<void> {
    try {
      await this.idempotency.finish({ scope: SCOPE, key, hash, body });
    } catch (error) {
      this.logger.warn(`idempotency finish failed: ${error instanceof Error ? error.message : 'error'}`);
    }
  }
}
