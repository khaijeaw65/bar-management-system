import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { IsNull, type Repository } from 'typeorm';
import type { IExpenseCategory, IExpenseCategoryPatch, ISoftDelete } from '../../domain/finance.types.js';
import { IExpenseCategoryRepository } from '../../domain/ports/expense-category.repository.port.js';
import { ExpenseCategoryEntity } from './expense-category.entity.js';
import { FINANCE_LIST_LIMIT } from './finance.sql.js';

@Injectable()
export class ExpenseCategoryTypeormRepository implements IExpenseCategoryRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async listLive(): Promise<IExpenseCategory[]> {
    const rows = await this.categories().find({
      where: { deletedAt: IsNull() },
      order: { sortOrder: 'ASC', name: 'ASC', id: 'ASC' },
      take: FINANCE_LIST_LIMIT,
    });
    return rows.map((row) => this.toCategory(row));
  }

  public async findLiveById(id: string): Promise<IExpenseCategory | null> {
    const row = await this.categories().findOne({ where: { id, deletedAt: IsNull() } });
    return row ? this.toCategory(row) : null;
  }

  public async lockLiveById(id: string): Promise<IExpenseCategory | null> {
    const row = await this.categories().findOne({
      where: { id, deletedAt: IsNull() },
      lock: { mode: 'pessimistic_write' },
    });
    return row ? this.toCategory(row) : null;
  }

  public async insert(name: string): Promise<IExpenseCategory> {
    const row = this.categories().create({
      name,
      sortOrder: await this.nextSortOrder(),
      isActive: true,
      isSystem: false,
      deletedAt: null,
      deletedBy: null,
    });
    return this.toCategory(await this.categories().save(row));
  }

  public async update(id: string, patch: IExpenseCategoryPatch): Promise<IExpenseCategory> {
    const row = await this.categories().findOneOrFail({ where: { id } });
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.isActive !== undefined) row.isActive = patch.isActive;
    return this.toCategory(await this.categories().save(row));
  }

  public async softDelete(input: ISoftDelete): Promise<void> {
    const row = await this.categories().findOneOrFail({ where: { id: input.id } });
    row.deletedAt = input.deletedAt;
    row.deletedBy = input.deletedBy;
    await this.categories().save(row);
  }

  private categories(): Repository<ExpenseCategoryEntity> {
    return this.txHost.tx.getRepository(ExpenseCategoryEntity);
  }

  // Deleted rows count too, so a new category never takes a deleted one's place.
  private async nextSortOrder(): Promise<number> {
    const rows: Array<{ next: number }> = await this.txHost.tx.query(
      `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM expense_category`,
    );
    return Number(rows[0]?.next);
  }

  private toCategory(row: ExpenseCategoryEntity): IExpenseCategory {
    return { id: row.id, name: row.name, sortOrder: row.sortOrder, isActive: row.isActive, isSystem: row.isSystem };
  }
}
