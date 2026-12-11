import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { In, type Repository } from 'typeorm';
import { ISupplierRepository } from '../../domain/ports/supplier.repository.port.js';
import type { ISupplier, ISupplierFields } from '../../domain/purchasing.types.js';
import { SupplierNameTakenError } from '../../domain/supplier.errors.js';
import { SupplierEntity } from './supplier.entity.js';
import { isNameCollision, SUPPLIER_LIST_LIMIT } from './supplier.sql.js';

@Injectable()
export class SupplierTypeormRepository implements ISupplierRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async insert(fields: ISupplierFields): Promise<ISupplier> {
    const row = this.suppliers().create({
      name: fields.name,
      contactName: fields.contactName,
      phone: fields.phone,
      lineId: fields.lineId,
      creditDays: fields.creditDays,
      note: fields.note,
      isActive: true,
    });
    const saved = await this.saveNamed(row);
    return await this.reread(saved.id);
  }

  public async findById(id: string): Promise<ISupplier | null> {
    const row = await this.suppliers().findOne({ where: { id } });
    return row ? this.toSupplier(row) : null;
  }

  public async findByIds(ids: readonly string[]): Promise<ISupplier[]> {
    if (ids.length === 0) return [];
    const rows = await this.suppliers().find({ where: { id: In([...ids]) } });
    return rows.map((row) => this.toSupplier(row));
  }

  public async lockById(id: string): Promise<ISupplier | null> {
    const row = await this.suppliers().findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    return row ? this.toSupplier(row) : null;
  }

  public async update(id: string, fields: ISupplierFields): Promise<ISupplier> {
    const row = await this.suppliers().findOneOrFail({ where: { id } });
    row.name = fields.name;
    row.contactName = fields.contactName;
    row.phone = fields.phone;
    row.lineId = fields.lineId;
    row.creditDays = fields.creditDays;
    row.note = fields.note;
    await this.saveNamed(row);
    return await this.reread(id);
  }

  public async archive(id: string): Promise<ISupplier> {
    const row = await this.suppliers().findOneOrFail({ where: { id } });
    row.isActive = false;
    await this.suppliers().save(row);
    return await this.reread(id);
  }

  public async listActive(): Promise<ISupplier[]> {
    const rows = await this.suppliers()
      .createQueryBuilder('supplier')
      .where('supplier.isActive = TRUE')
      .orderBy('LOWER(supplier.name)')
      .addOrderBy('supplier.id')
      .limit(SUPPLIER_LIST_LIMIT)
      .getMany();
    return rows.map((row) => this.toSupplier(row));
  }

  private suppliers(): Repository<SupplierEntity> {
    return this.txHost.tx.getRepository(SupplierEntity);
  }

  private async saveNamed(row: SupplierEntity): Promise<SupplierEntity> {
    try {
      return await this.suppliers().save(row);
    } catch (error) {
      if (isNameCollision(error)) throw new SupplierNameTakenError();
      throw error;
    }
  }

  private async reread(id: string): Promise<ISupplier> {
    return this.toSupplier(await this.suppliers().findOneOrFail({ where: { id } }));
  }

  private toSupplier(row: SupplierEntity): ISupplier {
    return {
      id: row.id,
      name: row.name,
      contactName: row.contactName,
      phone: row.phone,
      lineId: row.lineId,
      creditDays: row.creditDays,
      note: row.note,
      isActive: row.isActive,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
