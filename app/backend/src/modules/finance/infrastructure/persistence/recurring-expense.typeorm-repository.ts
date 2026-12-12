import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { IsNull, type Repository } from 'typeorm';
import type { IRecurringExpense, IRecurringExpenseFilter, IRecurringExpenseWrite } from '../../domain/finance.types.js';
import { IRecurringExpenseRepository } from '../../domain/ports/recurring-expense.repository.port.js';
import {
  FINANCE_LIST_LIMIT,
  TEMPLATE_BY_ID_SQL,
  TEMPLATE_LOCK_BY_ID_SQL,
  TEMPLATES_LIVE_SQL,
  toRecurring,
} from './finance.sql.js';
import { RecurringExpenseEntity } from './recurring-expense.entity.js';

@Injectable()
export class RecurringExpenseTypeormRepository implements IRecurringExpenseRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async listLive(filter: IRecurringExpenseFilter): Promise<IRecurringExpense[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(TEMPLATES_LIVE_SQL, [
      filter.categoryId,
      filter.openOnly,
    ]);
    return rows.map((row) => toRecurring(row));
  }

  public async findById(id: string): Promise<IRecurringExpense | null> {
    return await this.oneTemplate(TEMPLATE_BY_ID_SQL, id);
  }

  public async lockById(id: string): Promise<IRecurringExpense | null> {
    return await this.oneTemplate(TEMPLATE_LOCK_BY_ID_SQL, id);
  }

  public async insert(input: IRecurringExpenseWrite): Promise<string> {
    const row = this.templates().create({
      categoryId: input.categoryId,
      name: input.name,
      amount: input.amount,
      activeFrom: input.activeFrom,
      activeUntil: null,
    });
    return (await this.templates().save(row)).id;
  }

  public async end(id: string, activeUntil: string): Promise<void> {
    const row = await this.templates().findOneOrFail({ where: { id } });
    row.activeUntil = activeUntil;
    await this.templates().save(row);
  }

  // One read, one save (NEST-51): the audit subscriber sees every ended row.
  public async endOpenOfCategory(categoryId: string, activeUntil: string): Promise<void> {
    const rows = await this.templates().find({
      where: { categoryId, activeUntil: IsNull() },
      take: FINANCE_LIST_LIMIT,
    });
    for (const row of rows) row.activeUntil = activeUntil;
    await this.templates().save(rows);
  }

  private templates(): Repository<RecurringExpenseEntity> {
    return this.txHost.tx.getRepository(RecurringExpenseEntity);
  }

  private async oneTemplate(sql: string, id: string): Promise<IRecurringExpense | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(sql, [id]);
    const [row] = rows;
    return row ? toRecurring(row) : null;
  }
}
