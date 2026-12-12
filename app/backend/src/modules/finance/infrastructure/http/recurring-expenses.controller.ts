import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  CreateRecurringExpenseSchema,
  RecurringExpenseListQuerySchema,
  RecurringExpenseListSchema,
  RecurringExpenseSchema,
  UuidSchema,
  type RecurringExpense,
  type RecurringExpenseList,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { RecurringExpenseService } from '../../application/recurring-expense.service.js';

@ApiTags('finance')
@Controller('recurring-expenses')
export class RecurringExpensesController {
  public constructor(private readonly recurringExpenseService: RecurringExpenseService) {}

  @Get()
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Recurring monthly costs of categories not deleted',
    description:
      `${staffAccess('finance:manage')} Optional categoryId; active=true keeps open templates only. ` +
      'Ordered by activeFrom desc, then name. Status: ended once an end is set, upcoming before its first day, else active.',
  })
  @ApiQuery({ name: 'categoryId', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiQuery({ name: 'active', required: false, schema: zodToOpenApi(RecurringExpenseListQuerySchema.shape.active) })
  @ApiEnvelopedOk(RecurringExpenseListSchema)
  public async list(@Query() query: unknown): Promise<RecurringExpenseList> {
    return await this.recurringExpenseService.list(RecurringExpenseListQuerySchema.parse(query));
  }

  @Post()
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Add a recurring monthly cost',
    description:
      `${staffAccess('finance:manage')} Counts from the 1st of firstMonth, every month until ended. ` +
      'A month before today’s business month, or an unusable category → 400 VALIDATION_ERROR.',
  })
  @ApiBody({ schema: zodToOpenApi(CreateRecurringExpenseSchema) })
  @ApiEnvelopedCreated(RecurringExpenseSchema)
  public async create(@Body() body: unknown): Promise<RecurringExpense> {
    return await this.recurringExpenseService.create(CreateRecurringExpenseSchema.parse(body));
  }

  @Post(':id/end')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'End a recurring monthly cost',
    description:
      `${staffAccess('finance:manage')} No body. Counts through the current business month, then stops. ` +
      'Unknown id → 404; already ended → 400 VALIDATION_ERROR.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(RecurringExpenseSchema)
  public async end(@Param('id') id: string): Promise<RecurringExpense> {
    return await this.recurringExpenseService.end(requireUuid(id, 'ไม่พบค่าใช้จ่ายประจำ'));
  }
}
