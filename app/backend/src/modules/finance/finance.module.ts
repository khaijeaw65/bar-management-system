import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogService } from '../../common/audit/audit-log.service.js';
import { Clock } from '../../common/clock.js';
import { SystemClock } from '../../common/system-clock.js';
import { IamModule } from '../iam/iam.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { VenueModule } from '../venue/venue.module.js';
import { ExpenseCategoryService } from './application/expense-category.service.js';
import { ExpenseService } from './application/expense.service.js';
import { FinancePinService } from './application/finance-pin.service.js';
import { FinanceTodayService } from './application/finance-today.service.js';
import { PnlLedgerService } from './application/pnl-ledger.service.js';
import { PnlService } from './application/pnl.service.js';
import { RecurringExpenseService } from './application/recurring-expense.service.js';
import { IExpenseCategoryRepository } from './domain/ports/expense-category.repository.port.js';
import { IExpenseListQuery } from './domain/ports/expense-list.query.port.js';
import { IExpenseRepository } from './domain/ports/expense.repository.port.js';
import { IOtherIncomeQuery } from './domain/ports/other-income.query.port.js';
import { IPnlQuery } from './domain/ports/pnl.query.port.js';
import { IRecurringExpenseRepository } from './domain/ports/recurring-expense.repository.port.js';
import { ExpenseCategoriesController } from './infrastructure/http/expense-categories.controller.js';
import { ExpensesController } from './infrastructure/http/expenses.controller.js';
import { PnlController } from './infrastructure/http/pnl.controller.js';
import { RecurringExpensesController } from './infrastructure/http/recurring-expenses.controller.js';
import { ExpenseCategoryTypeormRepository } from './infrastructure/persistence/expense-category.typeorm-repository.js';
import { ExpenseListTypeormQuery } from './infrastructure/persistence/expense-list.typeorm-query.js';
import { ExpenseTypeormRepository } from './infrastructure/persistence/expense.typeorm-repository.js';
import { financeEntities } from './infrastructure/persistence/finance.entities.js';
import { OtherIncomeTypeormQuery } from './infrastructure/persistence/other-income.typeorm-query.js';
import { PnlTypeormQueries } from './infrastructure/persistence/pnl.typeorm-queries.js';
import { RecurringExpenseTypeormRepository } from './infrastructure/persistence/recurring-expense.typeorm-repository.js';

/** Expenses, recurring costs, categories and the P&L read from them and other modules' rows (features/expenses-pnl F①–F③). Exports nothing. */
@Module({
  imports: [TypeOrmModule.forFeature(financeEntities), IamModule, VenueModule, InventoryModule],
  controllers: [ExpenseCategoriesController, ExpensesController, RecurringExpensesController, PnlController],
  providers: [
    { provide: IExpenseCategoryRepository, useClass: ExpenseCategoryTypeormRepository },
    { provide: IExpenseRepository, useClass: ExpenseTypeormRepository },
    { provide: IRecurringExpenseRepository, useClass: RecurringExpenseTypeormRepository },
    { provide: IExpenseListQuery, useClass: ExpenseListTypeormQuery },
    { provide: IPnlQuery, useClass: PnlTypeormQueries },
    { provide: IOtherIncomeQuery, useClass: OtherIncomeTypeormQuery },
    { provide: Clock, useClass: SystemClock },
    AuditLogService,
    FinancePinService,
    FinanceTodayService,
    ExpenseCategoryService,
    ExpenseService,
    RecurringExpenseService,
    PnlLedgerService,
    PnlService,
  ],
})
export class FinanceModule {}
