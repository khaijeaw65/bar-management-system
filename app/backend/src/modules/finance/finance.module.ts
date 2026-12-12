import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogService } from '../../common/audit/audit-log.service.js';
import { Clock } from '../../common/clock.js';
import { SystemClock } from '../../common/system-clock.js';
import { IamModule } from '../iam/iam.module.js';
import { VenueModule } from '../venue/venue.module.js';
import { ExpenseCategoryService } from './application/expense-category.service.js';
import { ExpenseService } from './application/expense.service.js';
import { FinancePinService } from './application/finance-pin.service.js';
import { FinanceTodayService } from './application/finance-today.service.js';
import { RecurringExpenseService } from './application/recurring-expense.service.js';
import { IExpenseCategoryRepository } from './domain/ports/expense-category.repository.port.js';
import { IExpenseListQuery } from './domain/ports/expense-list.query.port.js';
import { IExpenseRepository } from './domain/ports/expense.repository.port.js';
import { IRecurringExpenseRepository } from './domain/ports/recurring-expense.repository.port.js';
import { ExpenseCategoriesController } from './infrastructure/http/expense-categories.controller.js';
import { ExpensesController } from './infrastructure/http/expenses.controller.js';
import { RecurringExpensesController } from './infrastructure/http/recurring-expenses.controller.js';
import { ExpenseCategoryTypeormRepository } from './infrastructure/persistence/expense-category.typeorm-repository.js';
import { ExpenseListTypeormQuery } from './infrastructure/persistence/expense-list.typeorm-query.js';
import { ExpenseTypeormRepository } from './infrastructure/persistence/expense.typeorm-repository.js';
import { financeEntities } from './infrastructure/persistence/finance.entities.js';
import { RecurringExpenseTypeormRepository } from './infrastructure/persistence/recurring-expense.typeorm-repository.js';

/** Expenses, recurring costs and categories (features/expenses-pnl F①). Exports nothing yet; F② adds the P&L reads. */
@Module({
  imports: [TypeOrmModule.forFeature(financeEntities), IamModule, VenueModule],
  controllers: [ExpenseCategoriesController, ExpensesController, RecurringExpensesController],
  providers: [
    { provide: IExpenseCategoryRepository, useClass: ExpenseCategoryTypeormRepository },
    { provide: IExpenseRepository, useClass: ExpenseTypeormRepository },
    { provide: IRecurringExpenseRepository, useClass: RecurringExpenseTypeormRepository },
    { provide: IExpenseListQuery, useClass: ExpenseListTypeormQuery },
    { provide: Clock, useClass: SystemClock },
    AuditLogService,
    FinancePinService,
    FinanceTodayService,
    ExpenseCategoryService,
    ExpenseService,
    RecurringExpenseService,
  ],
})
export class FinanceModule {}
