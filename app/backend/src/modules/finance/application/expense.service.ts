import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { ExpenseListQuery, ExpenseRow, ExpenseWrite } from '@bar/contracts';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import { DomainException } from '../../../common/domain-exception.js';
import { countsInMonth, monthBounds } from '../domain/finance-month.js';
import { ExpenseNotManualError } from '../domain/finance.errors.js';
import type { IExpense, IExpenseWrite } from '../domain/finance.types.js';
import { IExpenseListQuery } from '../domain/ports/expense-list.query.port.js';
import { IExpenseRepository } from '../domain/ports/expense.repository.port.js';
import { ExpenseCategoryService } from './expense-category.service.js';
import { softDeleteAudit } from './finance-audit.js';
import { toFinanceDomainError } from './finance-errors.js';
import { FinancePinService } from './finance-pin.service.js';
import { manualExpenseRow, monthRows } from './finance-responses.js';
import type { IFinanceApproval, IFinanceDelete } from './finance-service.types.js';

/** Manual expenses (R1, PS2, PS4) and the expense list (PS6: manual, recurring, receipt, event and payroll rows). */
@Injectable()
export class ExpenseService {
  public constructor(
    private readonly expenseRepository: IExpenseRepository,
    private readonly expenseListQuery: IExpenseListQuery,
    private readonly expenseCategoryService: ExpenseCategoryService,
    private readonly financePinService: FinancePinService,
    private readonly auditLogService: AuditLogService,
  ) {}

  public async list(query: ExpenseListQuery): Promise<ExpenseRow[]> {
    return await this.selectRows(query);
  }

  @Transactional()
  public async create(input: ExpenseWrite): Promise<ExpenseRow> {
    await this.expenseCategoryService.requireUsable(input.categoryId);
    const id = await this.expenseRepository.insertManual(this.toWrite(input));
    return await this.getRow(id);
  }

  public async update(id: string, input: ExpenseWrite): Promise<ExpenseRow> {
    try {
      return await this.saveExpense(id, input);
    } catch (error) {
      throw toFinanceDomainError(error);
    }
  }

  /** Order of checks (P-4): unknown / deleted 404 → not manual 409 → PIN 422 → write. */
  public async remove(input: IFinanceDelete): Promise<void> {
    try {
      await this.verifyDeletable(input.id);
      const approval = await this.financePinService.approve(input.callerId, input.pin);
      await this.softDeleteExpense(input, approval);
    } catch (error) {
      throw toFinanceDomainError(error);
    }
  }

  private async selectRows(query: ExpenseListQuery): Promise<ExpenseRow[]> {
    if (query.month !== undefined) return await this.listMonth(query.month);
    if (query.categoryId !== undefined) return await this.listCategory(query.categoryId);
    throw new Error('expense list query needs a month or a categoryId');
  }

  // Templates of deleted categories still count for the months they were active (R5). Days after today are listed
  // too: only the P&L waits for the day (P-7).
  private async listMonth(month: string): Promise<ExpenseRow[]> {
    const bounds = monthBounds(month);
    const manual = await this.expenseListQuery.manualInMonth(bounds);
    const started = await this.expenseListQuery.templatesStartedBy(bounds.last, bounds.first);
    const templates = started.filter((template) => countsInMonth(template, bounds));
    const sourced = await this.expenseListQuery.sourcedInMonth(bounds);
    return monthRows({ manual, templates, sourced }, bounds);
  }

  private async listCategory(categoryId: string): Promise<ExpenseRow[]> {
    const manual = await this.expenseListQuery.manualOfCategory(categoryId);
    return manual.map((expense) => manualExpenseRow(expense));
  }

  @Transactional()
  private async saveExpense(id: string, input: ExpenseWrite): Promise<ExpenseRow> {
    const expense = await this.getLockedExpense(id);
    this.verifyManual(expense);
    await this.expenseCategoryService.requireUsable(input.categoryId);
    await this.expenseRepository.update(expense.id, this.toWrite(input));
    return await this.getRow(expense.id);
  }

  private async verifyDeletable(id: string): Promise<void> {
    const expense = await this.expenseRepository.findLiveById(id);
    if (!expense) throw this.notFound();
    this.verifyManual(expense);
  }

  @Transactional()
  private async softDeleteExpense(input: IFinanceDelete, approval: IFinanceApproval): Promise<void> {
    const expense = await this.getLockedExpense(input.id);
    this.verifyManual(expense);
    await this.expenseRepository.softDelete({ id: expense.id, deletedBy: input.callerId, deletedAt: approval.approvedAt });
    await this.auditLogService.record(softDeleteAudit('expense', expense.id, approval));
  }

  private async getLockedExpense(id: string): Promise<IExpense> {
    const expense = await this.expenseRepository.lockLiveById(id);
    if (!expense) throw this.notFound();
    return expense;
  }

  private verifyManual(expense: IExpense): void {
    if (expense.source !== 'manual') throw new ExpenseNotManualError();
  }

  private async getRow(id: string): Promise<ExpenseRow> {
    const row = await this.expenseListQuery.manualById(id);
    if (!row) throw new Error(`expense ${id} missing after write`);
    return manualExpenseRow(row);
  }

  private toWrite(input: ExpenseWrite): IExpenseWrite {
    return { categoryId: input.categoryId, amount: input.amount, incurredOn: input.incurredOn, note: input.note };
  }

  private notFound(): DomainException {
    return new DomainException('NOT_FOUND', 'ไม่พบรายการค่าใช้จ่าย', 404);
  }
}
