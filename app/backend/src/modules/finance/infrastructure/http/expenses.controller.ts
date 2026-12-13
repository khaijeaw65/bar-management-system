import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ExpenseListQuerySchema,
  ExpenseListSchema,
  ExpenseRowSchema,
  ExpenseWriteSchema,
  FinancePinSchema,
  OkSchema,
  UuidSchema,
  type ExpenseList,
  type ExpenseRow,
  type Ok,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { ExpenseService } from '../../application/expense.service.js';
import { ApiPinRefused } from './finance-openapi.js';

const NOT_FOUND = 'ไม่พบรายการค่าใช้จ่าย';

@ApiTags('finance')
@Controller('expenses')
export class ExpensesController {
  public constructor(private readonly expenseService: ExpenseService) {}

  @Get()
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Expenses of a month, or of a category',
    description:
      `${staffAccess('finance:manage')} Exactly one of month / categoryId, else 400. ` +
      'month: manual rows dated in it, one row per recurring template that counts in it (dated the 1st), and the ' +
      'read-only receipt expense lines, published events’ performer fees and payroll rows on its business days, ' +
      'later days included; at most 500 rows. categoryId: that category’s manual rows, every month. ' +
      'Newest incurredOn first, then manual, recurring, receipt, event, payroll.',
  })
  @ApiQuery({ name: 'month', required: false, schema: zodToOpenApi(ExpenseListQuerySchema.shape.month) })
  @ApiQuery({ name: 'categoryId', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(ExpenseListSchema)
  public async list(@Query() query: unknown): Promise<ExpenseList> {
    return await this.expenseService.list(ExpenseListQuerySchema.parse(query));
  }

  @Post()
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Record a manual expense',
    description:
      `${staffAccess('finance:manage')} Whole form. A category that is unknown, deleted, inactive or the ` +
      'system one → 400 VALIDATION_ERROR.',
  })
  @ApiBody({ schema: zodToOpenApi(ExpenseWriteSchema) })
  @ApiEnvelopedCreated(ExpenseRowSchema)
  public async create(@Body() body: unknown): Promise<ExpenseRow> {
    return await this.expenseService.create(ExpenseWriteSchema.parse(body));
  }

  @Patch(':id')
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Edit a manual expense (whole form)',
    description:
      `${staffAccess('finance:manage')} Unknown or deleted id → 404; not a manual row → 409 EXPENSE_NOT_MANUAL; ` +
      'unusable category → 400 VALIDATION_ERROR.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ExpenseWriteSchema) })
  @ApiEnvelopedOk(ExpenseRowSchema)
  public async update(@Param('id') id: string, @Body() body: unknown): Promise<ExpenseRow> {
    const parsed = ExpenseWriteSchema.parse(body);
    return await this.expenseService.update(requireUuid(id, NOT_FOUND), parsed);
  }

  @Delete(':id')
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Delete a manual expense with a PIN (soft delete)',
    description:
      `${staffAccess('finance:manage')} JSON body { pin }: the 4-digit PIN of any staff holding finance:manage. ` +
      'One audit row. Unknown or deleted id → 404; not a manual row → 409 EXPENSE_NOT_MANUAL; ' +
      'wrong PIN → 422 PIN_INVALID; too many wrong PINs → 429 PIN_LOCKED.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(FinancePinSchema) })
  @ApiEnvelopedOk(OkSchema)
  @ApiPinRefused()
  public async remove(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<Ok> {
    const { pin } = FinancePinSchema.parse(body);
    await this.expenseService.remove({ id: requireUuid(id, NOT_FOUND), pin, callerId: user.sub });
    return { ok: true };
  }
}
