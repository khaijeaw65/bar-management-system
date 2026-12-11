import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  InventoryTransactionListSchema,
  InventoryTransactionQuerySchema,
  type InventoryTransactionList,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedOk, ApiStandardErrors } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { StockHistoryQuery } from '../../application/stock-history.query.js';

@ApiTags('inventory')
@ApiStandardErrors()
@Controller('inventory/transactions')
export class StockTransactionsController {
  public constructor(private readonly stockHistoryQuery: StockHistoryQuery) {}

  @Get()
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Stock history (ledger), newest first',
    description:
      `${staffAccess('inventory:manage')} 50 rows a page by created_at desc, id desc; pass nextCursor as \`cursor\` ` +
      'for the next page (null = end). Unknown or malformed cursor → 400 VALIDATION_ERROR.',
  })
  @ApiQuery({ name: 'itemId', required: false, schema: zodToOpenApi(InventoryTransactionQuerySchema.shape.itemId) })
  @ApiQuery({ name: 'type', required: false, schema: zodToOpenApi(InventoryTransactionQuerySchema.shape.type) })
  @ApiQuery({ name: 'cursor', required: false, schema: zodToOpenApi(InventoryTransactionQuerySchema.shape.cursor) })
  @ApiEnvelopedOk(InventoryTransactionListSchema)
  public async page(@Query() query: unknown): Promise<InventoryTransactionList> {
    return await this.stockHistoryQuery.page(InventoryTransactionQuerySchema.parse(query));
  }
}
