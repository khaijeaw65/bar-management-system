import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { CreateRecurringExpense, RecurringExpense, RecurringExpenseListQuery } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { monthBounds, monthOf } from '../domain/finance-month.js';
import type { IRecurringExpense, IRecurringExpenseFilter, IRecurringExpenseWrite } from '../domain/finance.types.js';
import { IRecurringExpenseRepository } from '../domain/ports/recurring-expense.repository.port.js';
import { ExpenseCategoryService } from './expense-category.service.js';
import { recurringExpenseResponse } from './finance-responses.js';
import { FinanceTodayService } from './finance-today.service.js';

/** Recurring monthly costs (F4, PS3): never edited in place — end one and add another. */
@Injectable()
export class RecurringExpenseService {
  public constructor(
    private readonly recurringExpenseRepository: IRecurringExpenseRepository,
    private readonly expenseCategoryService: ExpenseCategoryService,
    private readonly financeTodayService: FinanceTodayService,
  ) {}

  public async list(query: RecurringExpenseListQuery): Promise<RecurringExpense[]> {
    const templates = await this.recurringExpenseRepository.listLive(this.toFilter(query));
    const today = await this.financeTodayService.today();
    return templates.map((template) => recurringExpenseResponse(template, today));
  }

  public async create(input: CreateRecurringExpense): Promise<RecurringExpense> {
    const today = await this.financeTodayService.today();
    this.verifyNotPastMonth(input.firstMonth, today);
    return await this.insertTemplate(input, today);
  }

  /** Stops the template at the end of today's business month (PS3: counts through this month, then stops). */
  public async end(id: string): Promise<RecurringExpense> {
    const today = await this.financeTodayService.today();
    return await this.endTemplate(id, today);
  }

  @Transactional()
  private async insertTemplate(input: CreateRecurringExpense, today: string): Promise<RecurringExpense> {
    await this.expenseCategoryService.requireUsable(input.categoryId);
    const id = await this.recurringExpenseRepository.insert(this.toWrite(input));
    return await this.getResponse(id, today);
  }

  @Transactional()
  private async endTemplate(id: string, today: string): Promise<RecurringExpense> {
    const template = await this.getLockedTemplate(id);
    this.verifyOpen(template);
    await this.recurringExpenseRepository.end(template.id, monthBounds(monthOf(today)).last);
    return await this.getResponse(template.id, today);
  }

  // A past first month would change a P&L already reported (R1).
  private verifyNotPastMonth(firstMonth: string, today: string): void {
    if (firstMonth < monthOf(today)) {
      throw new DomainException('VALIDATION_ERROR', 'เริ่มย้อนหลังไม่ได้ — เลือกเดือนนี้หรือเดือนถัดไป', 400);
    }
  }

  private verifyOpen(template: IRecurringExpense): void {
    if (template.activeUntil !== null) {
      throw new DomainException('VALIDATION_ERROR', 'รายการนี้สิ้นสุดแล้ว', 400);
    }
  }

  private async getLockedTemplate(id: string): Promise<IRecurringExpense> {
    const template = await this.recurringExpenseRepository.lockById(id);
    if (!template) throw new DomainException('NOT_FOUND', 'ไม่พบค่าใช้จ่ายประจำ', 404);
    return template;
  }

  private async getResponse(id: string, today: string): Promise<RecurringExpense> {
    const template = await this.recurringExpenseRepository.findById(id);
    if (!template) throw new Error(`recurring_expense ${id} missing after write`);
    return recurringExpenseResponse(template, today);
  }

  private toFilter(query: RecurringExpenseListQuery): IRecurringExpenseFilter {
    return { categoryId: query.categoryId === undefined ? null : query.categoryId, openOnly: query.active === 'true' };
  }

  private toWrite(input: CreateRecurringExpense): IRecurringExpenseWrite {
    return { categoryId: input.categoryId, name: input.name, amount: input.amount, activeFrom: monthBounds(input.firstMonth).first };
  }
}
