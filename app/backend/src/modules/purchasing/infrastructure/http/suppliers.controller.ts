import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CreateSupplierSchema,
  SupplierListSchema,
  SupplierSchema,
  UpdateSupplierSchema,
  UuidSchema,
  type Supplier,
  type SupplierList,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { SupplierService } from '../../application/supplier.service.js';
import type { ISupplier } from '../../domain/purchasing.types.js';

const NOT_FOUND = 'ไม่พบผู้ขาย';

@ApiTags('purchasing')
@Controller('purchasing/suppliers')
export class SuppliersController {
  public constructor(private readonly supplierService: SupplierService) {}

  @Get()
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Active suppliers ordered by name',
    description: `${staffAccess('purchasing:manage')} Returns active suppliers only, ordered by name (max 500).`,
  })
  @ApiEnvelopedOk(SupplierListSchema)
  public async list(): Promise<SupplierList> {
    const suppliers = await this.supplierService.list();
    return suppliers.map((supplier) => this.toResponse(supplier));
  }

  @Post()
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Create a supplier',
    description: `${staffAccess('purchasing:manage')} Unique active name (case/space insensitive) → 409 SUPPLIER_NAME_TAKEN.`,
  })
  @ApiBody({ schema: zodToOpenApi(CreateSupplierSchema) })
  @ApiEnvelopedCreated(SupplierSchema)
  public async create(@Body() body: unknown): Promise<Supplier> {
    const parsed = CreateSupplierSchema.parse(body);
    return this.toResponse(await this.supplierService.create(parsed));
  }

  @Patch(':id')
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Edit a supplier (whole form)',
    description: `${staffAccess('purchasing:manage')} Active and archived suppliers can be edited. Active name clash → 409 SUPPLIER_NAME_TAKEN.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(UpdateSupplierSchema) })
  @ApiEnvelopedOk(SupplierSchema)
  public async update(@Param('id') id: string, @Body() body: unknown): Promise<Supplier> {
    const parsed = UpdateSupplierSchema.parse(body);
    return this.toResponse(await this.supplierService.update(requireUuid(id, NOT_FOUND), parsed));
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Archive a supplier',
    description: `${staffAccess('purchasing:manage')} Repeat-safe: archiving an already archived supplier returns the same record.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(SupplierSchema)
  public async archive(@Param('id') id: string): Promise<Supplier> {
    return this.toResponse(await this.supplierService.archive(requireUuid(id, NOT_FOUND)));
  }

  private toResponse(supplier: ISupplier): Supplier {
    return {
      id: supplier.id,
      name: supplier.name,
      contactName: supplier.contactName,
      phone: supplier.phone,
      lineId: supplier.lineId,
      creditDays: supplier.creditDays,
      note: supplier.note,
      isActive: supplier.isActive,
      createdAt: supplier.createdAt.toISOString(),
      updatedAt: supplier.updatedAt.toISOString(),
    };
  }
}
