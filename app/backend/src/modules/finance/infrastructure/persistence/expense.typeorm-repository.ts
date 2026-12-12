import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { IsNull, type Repository } from 'typeorm';
import type { IExpense, IExpenseWrite, ISoftDelete } from '../../domain/finance.types.js';
import { IExpenseRepository } from '../../domain/ports/expense.repository.port.js';
import { ExpenseEntity } from './expense.entity.js';

@Injectable()
export class ExpenseTypeormRepository implements IExpenseRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async findLiveById(id: string): Promise<IExpense | null> {
    const row = await this.expenses().findOne({ where: { id, deletedAt: IsNull() } });
    return row ? this.toExpense(row) : null;
  }

  public async lockLiveById(id: string): Promise<IExpense | null> {
    const row = await this.expenses().findOne({
      where: { id, deletedAt: IsNull() },
      lock: { mode: 'pessimistic_write' },
    });
    return row ? this.toExpense(row) : null;
  }

  public async insertManual(input: IExpenseWrite): Promise<string> {
    const row = this.expenses().create({
      categoryId: input.categoryId,
      amount: input.amount,
      incurredOn: input.incurredOn,
      note: input.note,
      source: 'manual',
      sourceId: null,
      deletedAt: null,
      deletedBy: null,
    });
    return (await this.expenses().save(row)).id;
  }

  public async update(id: string, input: IExpenseWrite): Promise<void> {
    const row = await this.expenses().findOneOrFail({ where: { id } });
    row.categoryId = input.categoryId;
    row.amount = input.amount;
    row.incurredOn = input.incurredOn;
    row.note = input.note;
    await this.expenses().save(row);
  }

  public async softDelete(input: ISoftDelete): Promise<void> {
    const row = await this.expenses().findOneOrFail({ where: { id: input.id } });
    row.deletedAt = input.deletedAt;
    row.deletedBy = input.deletedBy;
    await this.expenses().save(row);
  }

  private expenses(): Repository<ExpenseEntity> {
    return this.txHost.tx.getRepository(ExpenseEntity);
  }

  private toExpense(row: ExpenseEntity): IExpense {
    return { id: row.id, categoryId: row.categoryId, source: row.source };
  }
}
