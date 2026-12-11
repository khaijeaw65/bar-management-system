import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { CreateSupplier, UpdateSupplier } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import type { ISupplier, ISupplierFields } from '../domain/purchasing.types.js';
import { SupplierNameTakenError } from '../domain/supplier.errors.js';

@Injectable()
export class SupplierService {
  public constructor(private readonly supplierRepository: ISupplierRepository) {}

  public async list(): Promise<ISupplier[]> {
    return await this.supplierRepository.listActive();
  }

  // Name clash is translated here after the failed transaction rolls back (TX-3).
  public async create(input: CreateSupplier): Promise<ISupplier> {
    try {
      return await this.createStored(input);
    } catch (error) {
      throw this.translateNameClash(error);
    }
  }

  public async update(id: string, input: UpdateSupplier): Promise<ISupplier> {
    try {
      return await this.updateExisting(id, input);
    } catch (error) {
      throw this.translateNameClash(error);
    }
  }

  @Transactional()
  public async archive(id: string): Promise<ISupplier> {
    const supplier = await this.getLockedSupplier(id);
    return await this.deactivate(supplier);
  }

  @Transactional()
  private async createStored(input: CreateSupplier): Promise<ISupplier> {
    return await this.supplierRepository.insert(this.toFields(input));
  }

  @Transactional()
  private async updateExisting(id: string, input: UpdateSupplier): Promise<ISupplier> {
    await this.getLockedSupplier(id);
    return await this.supplierRepository.update(id, this.toFields(input));
  }

  private async getLockedSupplier(id: string): Promise<ISupplier> {
    const supplier = await this.supplierRepository.lockById(id);
    if (!supplier) throw new DomainException('NOT_FOUND', 'ไม่พบผู้ขาย', 404);
    return supplier;
  }

  private async deactivate(supplier: ISupplier): Promise<ISupplier> {
    if (!supplier.isActive) return supplier;
    return await this.supplierRepository.archive(supplier.id);
  }

  private toFields(input: CreateSupplier): ISupplierFields {
    return {
      name: input.name,
      contactName: input.contactName,
      phone: input.phone,
      lineId: input.lineId,
      creditDays: input.creditDays,
      note: input.note,
    };
  }

  private translateNameClash(error: unknown): unknown {
    if (error instanceof SupplierNameTakenError) {
      return new DomainException('SUPPLIER_NAME_TAKEN', 'ชื่อผู้ขายนี้มีอยู่แล้ว', 409);
    }
    return error;
  }
}
