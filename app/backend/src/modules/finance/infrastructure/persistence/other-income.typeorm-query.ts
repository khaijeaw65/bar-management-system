import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { IOtherIncomeQuery } from '../../domain/ports/other-income.query.port.js';
import type { IMonthOtherIncome, IPnlSpan } from '../../domain/pnl.types.js';
import { OTHER_INCOME_SQL, toMonthOtherIncome } from './other-income.sql.js';

@Injectable()
export class OtherIncomeTypeormQuery implements IOtherIncomeQuery {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async totalsByMonth(span: IPnlSpan): Promise<IMonthOtherIncome[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(OTHER_INCOME_SQL, [span.from, span.to]);
    return rows.map((row) => toMonthOtherIncome(row));
  }
}
