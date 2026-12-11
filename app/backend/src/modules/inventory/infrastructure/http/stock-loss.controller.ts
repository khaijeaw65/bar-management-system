import { Body, Controller, Get, Headers, Logger, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  CreateLossExplanationSchema,
  LossExplanationSchema,
  StockLossDetailSchema,
  StockLossListSchema,
  StockLossQuerySchema,
  UuidSchema,
  type CreateLossExplanation,
  type LossExplanation,
  type StockLossDetail,
  type StockLossList,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { blankToNull, requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { idempotencyKey } from '../../../../common/idempotency/idempotency-key.js';
import { IdempotencyService } from '../../../../common/idempotency/idempotency.service.js';
import { requestHash } from '../../../../common/idempotency/request-hash.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk, ApiStandardErrors } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { LossExplanationService } from '../../application/loss-explanation.service.js';
import { StockLossReport } from '../../application/stock-loss.query.js';
import type { IExplanationRow } from '../../domain/stock-loss.types.js';

const SCOPE = 'loss-explanation';
const RANGE =
  '`from` / `to`: Bangkok business dates, inclusive, at most 92 days; default the last 7 business days up to today. ' +
  'Undone opens never count.';

@ApiTags('inventory')
@ApiStandardErrors()
@Controller('inventory')
export class StockLossController {
  private readonly logger = new Logger(StockLossController.name);

  public constructor(
    private readonly stockLossReport: StockLossReport,
    private readonly lossExplanationService: LossExplanationService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('loss')
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Loss per stock item for opens in a period',
    description:
      `${staffAccess('inventory:manage')} ${RANGE} unaccounted = missing − explained + unmet; unaccountedValue is ฿ ` +
      '(a null cost counts 0). Sorted by unaccountedValue desc, then name; at most 500 rows. `flagged=true` keeps ' +
      'items with an over-threshold or sold-beyond open or unmetQty > 0.',
  })
  @ApiQuery({ name: 'from', required: false, schema: zodToOpenApi(StockLossQuerySchema.shape.from) })
  @ApiQuery({ name: 'to', required: false, schema: zodToOpenApi(StockLossQuerySchema.shape.to) })
  @ApiQuery({ name: 'flagged', required: false, schema: zodToOpenApi(StockLossQuerySchema.shape.flagged) })
  @ApiEnvelopedOk(StockLossListSchema)
  public async list(@Query() query: unknown): Promise<StockLossList> {
    return { items: await this.stockLossReport.list(StockLossQuerySchema.parse(query)) };
  }

  @Get('items/:id/loss')
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: "One stock item's opens, explanations and resolved overrides in a period",
    description: `${staffAccess('inventory:manage')} ${RANGE} Opens newest first, at most 200. Unknown item → 404.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiQuery({ name: 'from', required: false, schema: zodToOpenApi(StockLossQuerySchema.shape.from) })
  @ApiQuery({ name: 'to', required: false, schema: zodToOpenApi(StockLossQuerySchema.shape.to) })
  @ApiEnvelopedOk(StockLossDetailSchema)
  public async detail(@Param('id') id: string, @Query() query: unknown): Promise<StockLossDetail> {
    const range = StockLossQuerySchema.pick({ from: true, to: true }).parse(query);
    return await this.stockLossReport.detail(requireUuid(id, 'ไม่พบรายการสต็อก'), range);
  }

  @Post('opens/:id/explanations')
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Explain part of an open\'s missing amount ("ตัดออกมีเหตุผล")',
    description:
      `${staffAccess('inventory:manage')} Stock is unchanged. qty ≤ missing − already explained; reason \`other\` needs ` +
      'a note; a first or undone open → 400 VALIDATION_ERROR. Optional Idempotency-Key: a replay returns the same row.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiHeader({ name: 'Idempotency-Key', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(CreateLossExplanationSchema) })
  @ApiEnvelopedCreated(LossExplanationSchema)
  public async explain(
    @Param('id') id: string,
    @Body() body: unknown,
    @Headers('idempotency-key') header: string | undefined,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<LossExplanation> {
    const openId = requireUuid(id, 'ไม่พบการเปิดของ');
    const parsed = CreateLossExplanationSchema.parse(body);
    const key = idempotencyKey(header);
    const hash = requestHash({ openId, ...parsed });
    const gate = await this.idempotency.begin<LossExplanation>({ scope: SCOPE, key, hash });
    if (gate.kind === 'replay') return gate.body;
    return await this.explainNew({ openId, parsed, staffId: user.sub }, key, hash);
  }

  private async explainNew(
    input: { openId: string; parsed: CreateLossExplanation; staffId: string },
    key: string | null,
    hash: string,
  ): Promise<LossExplanation> {
    const row = await this.runOrCancel(input, key);
    // TX-5 / P-8 rule: the row is committed from here on — never cancel the key after this point.
    const explanation = await this.lossExplanationService.present(row);
    await this.finishQuietly(key, hash, explanation);
    return explanation;
  }

  private async runOrCancel(
    input: { openId: string; parsed: CreateLossExplanation; staffId: string },
    key: string | null,
  ): Promise<IExplanationRow> {
    try {
      return await this.lossExplanationService.explain({
        openId: input.openId,
        qty: input.parsed.qty,
        reason: input.parsed.reason,
        note: blankToNull(input.parsed.note),
        staffId: input.staffId,
      });
    } catch (error) {
      await this.idempotency.cancel(SCOPE, key);
      throw error;
    }
  }

  // The row is committed: a failed finish is logged, never cancelled (P-8 rule, same here).
  private async finishQuietly(key: string | null, hash: string, body: LossExplanation): Promise<void> {
    try {
      await this.idempotency.finish({ scope: SCOPE, key, hash, body });
    } catch (error) {
      this.logger.warn(`idempotency finish failed: ${error instanceof Error ? error.message : 'error'}`);
    }
  }
}
