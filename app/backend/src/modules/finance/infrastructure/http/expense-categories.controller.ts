import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CreateExpenseCategorySchema,
  ExpenseCategoryListSchema,
  ExpenseCategorySchema,
  FinancePinSchema,
  OkSchema,
  UpdateExpenseCategorySchema,
  UuidSchema,
  type ExpenseCategory,
  type ExpenseCategoryList,
  type Ok,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { ExpenseCategoryService } from '../../application/expense-category.service.js';
import { ApiPinRefused } from './finance-openapi.js';

const NOT_FOUND = 'ไม่พบหมวดค่าใช้จ่าย';

@ApiTags('finance')
@Controller('expense-categories')
export class ExpenseCategoriesController {
  public constructor(private readonly categoryService: ExpenseCategoryService) {}

  @Get()
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Expense categories, active and inactive (deleted ones never)',
    description: `${staffAccess('finance:manage')} Ordered by sortOrder, then name.`,
  })
  @ApiEnvelopedOk(ExpenseCategoryListSchema)
  public async list(): Promise<ExpenseCategoryList> {
    return await this.categoryService.list();
  }

  @Post()
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Add an expense category',
    description: `${staffAccess('finance:manage')} Trimmed name, 1–100 chars. Added after the last sort order.`,
  })
  @ApiBody({ schema: zodToOpenApi(CreateExpenseCategorySchema) })
  @ApiEnvelopedCreated(ExpenseCategorySchema)
  public async create(@Body() body: unknown): Promise<ExpenseCategory> {
    return await this.categoryService.create(CreateExpenseCategorySchema.parse(body));
  }

  @Patch(':id')
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Rename, deactivate or reactivate an expense category',
    description:
      `${staffAccess('finance:manage')} Partial: name, isActive (at least one). ` +
      'Unknown or deleted id → 404; the system category → 409 SYSTEM_CATEGORY.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(UpdateExpenseCategorySchema) })
  @ApiEnvelopedOk(ExpenseCategorySchema)
  public async update(@Param('id') id: string, @Body() body: unknown): Promise<ExpenseCategory> {
    const parsed = UpdateExpenseCategorySchema.parse(body);
    return await this.categoryService.update(requireUuid(id, NOT_FOUND), parsed);
  }

  @Delete(':id')
  @RequirePermissions('finance:manage')
  @ApiOperation({
    summary: 'Delete an expense category with a PIN (soft delete)',
    description:
      `${staffAccess('finance:manage')} JSON body { pin }: the 4-digit PIN of any staff holding finance:manage. ` +
      'Its expenses keep the category (shown as deleted); its open recurring templates end today; one audit row. ' +
      'Unknown or deleted id → 404; the system category → 409 SYSTEM_CATEGORY; wrong PIN → 422 PIN_INVALID; ' +
      'too many wrong PINs → 429 PIN_LOCKED.',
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
    await this.categoryService.remove({ id: requireUuid(id, NOT_FOUND), pin, callerId: user.sub });
    return { ok: true };
  }
}
