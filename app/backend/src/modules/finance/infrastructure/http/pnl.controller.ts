import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  PnlItemListSchema,
  PnlQuerySchema,
  PnlSchema,
  type Pnl,
  type PnlItemList,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { PnlService } from '../../application/pnl.service.js';

const BAD_QUERY = 'A missing or unknown period, or a date that is not YYYY-MM-DD → 400 VALIDATION_ERROR.';

@ApiTags('finance')
@Controller('pnl')
export class PnlController {
  public constructor(private readonly pnlService: PnlService) {}

  @Get()
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Profit and loss of a business day, month or year, beside the period before',
    description:
      `${staffAccess('finance:manage')} period=day|month|year holding date. The day view has no netProfit; ` +
      'the year view adds months. While the period is running, previous covers the same span of the one before. ' +
      'otherIncome has one line per kind (whole_bar_fee, forfeited_deposit, ticket), largest first. Receipt lines, ' +
      'performer fees, payroll rows and other income dated after today do not count yet. ' +
      BAD_QUERY,
  })
  @ApiQuery({ name: 'period', schema: zodToOpenApi(PnlQuerySchema.shape.period) })
  @ApiQuery({ name: 'date', schema: zodToOpenApi(PnlQuerySchema.shape.date) })
  @ApiEnvelopedOk(PnlSchema)
  public async summary(@Query() query: unknown): Promise<Pnl> {
    return await this.pnlService.summary(PnlQuerySchema.parse(query));
  }

  @Get('items')
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Margin per menu item sold in a period',
    description:
      `${staffAccess('finance:manage')} Items with a sold line, charge items never. Best profit first; ` +
      `an item with no recipe has no cost and comes last. ${BAD_QUERY}`,
  })
  @ApiQuery({ name: 'period', schema: zodToOpenApi(PnlQuerySchema.shape.period) })
  @ApiQuery({ name: 'date', schema: zodToOpenApi(PnlQuerySchema.shape.date) })
  @ApiEnvelopedOk(PnlItemListSchema)
  public async items(@Query() query: unknown): Promise<PnlItemList> {
    return await this.pnlService.items(PnlQuerySchema.parse(query));
  }
}
