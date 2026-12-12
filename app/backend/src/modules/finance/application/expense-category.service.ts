import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { CreateExpenseCategory, UpdateExpenseCategory } from '@bar/contracts';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import { DomainException } from '../../../common/domain-exception.js';
import { SystemCategoryError } from '../domain/finance.errors.js';
import type { IExpenseCategory } from '../domain/finance.types.js';
import { IExpenseCategoryRepository } from '../domain/ports/expense-category.repository.port.js';
import { IRecurringExpenseRepository } from '../domain/ports/recurring-expense.repository.port.js';
import { softDeleteAudit } from './finance-audit.js';
import { categoryNotFound, toFinanceDomainError } from './finance-errors.js';
import { FinancePinService } from './finance-pin.service.js';
import type { IFinanceApproval, IFinanceDelete } from './finance-service.types.js';
import { FinanceTodayService } from './finance-today.service.js';

/** Expense categories (R1, R5, PS5): list, add, rename / deactivate, and soft delete with a PIN. */
@Injectable()
export class ExpenseCategoryService {
  public constructor(
    private readonly categoryRepository: IExpenseCategoryRepository,
    private readonly recurringExpenseRepository: IRecurringExpenseRepository,
    private readonly financePinService: FinancePinService,
    private readonly financeTodayService: FinanceTodayService,
    private readonly auditLogService: AuditLogService,
  ) {}

  public async list(): Promise<IExpenseCategory[]> {
    return await this.categoryRepository.listLive();
  }

  @Transactional()
  public async create(input: CreateExpenseCategory): Promise<IExpenseCategory> {
    return await this.categoryRepository.insert(input.name);
  }

  public async update(id: string, input: UpdateExpenseCategory): Promise<IExpenseCategory> {
    try {
      return await this.saveCategory(id, input);
    } catch (error) {
      throw toFinanceDomainError(error);
    }
  }

  /** Order of checks (P-4): unknown / deleted 404 → system 409 → PIN 422 → write. */
  public async remove(input: IFinanceDelete): Promise<void> {
    try {
      await this.verifyDeletable(input.id);
      const approval = await this.financePinService.approve(input.callerId, input.pin);
      const today = await this.financeTodayService.today();
      await this.softDeleteCategory(input, approval, today);
    } catch (error) {
      throw toFinanceDomainError(error);
    }
  }

  /**
   * A category an expense or a template may be written against: live, active and not the system one.
   * Locked, so a concurrent deactivate or delete waits for the caller's write (call inside its transaction).
   */
  public async requireUsable(id: string): Promise<IExpenseCategory> {
    const category = await this.categoryRepository.lockLiveById(id);
    return this.verifyUsable(category);
  }

  @Transactional()
  private async saveCategory(id: string, input: UpdateExpenseCategory): Promise<IExpenseCategory> {
    const category = await this.getLockedCategory(id);
    this.verifyNotSystem(category);
    return await this.categoryRepository.update(id, { name: input.name, isActive: input.isActive });
  }

  private async verifyDeletable(id: string): Promise<void> {
    const category = await this.categoryRepository.findLiveById(id);
    if (!category) throw categoryNotFound();
    this.verifyNotSystem(category);
  }

  /** Expenses keep the category (they show it as deleted); open templates stop today (R5). */
  @Transactional()
  private async softDeleteCategory(input: IFinanceDelete, approval: IFinanceApproval, today: string): Promise<void> {
    const category = await this.getLockedCategory(input.id);
    this.verifyNotSystem(category);
    await this.categoryRepository.softDelete({ id: category.id, deletedBy: input.callerId, deletedAt: approval.approvedAt });
    await this.recurringExpenseRepository.endOpenOfCategory(category.id, today);
    await this.auditLogService.record(softDeleteAudit('expense_category', category.id, approval));
  }

  private async getLockedCategory(id: string): Promise<IExpenseCategory> {
    const category = await this.categoryRepository.lockLiveById(id);
    if (!category) throw categoryNotFound();
    return category;
  }

  private verifyNotSystem(category: IExpenseCategory): void {
    if (category.isSystem) throw new SystemCategoryError();
  }

  private verifyUsable(category: IExpenseCategory | null): IExpenseCategory {
    if (!category || !category.isActive || category.isSystem) {
      throw new DomainException('VALIDATION_ERROR', 'หมวดนี้ใช้บันทึกไม่ได้ (ไม่พบ ปิดใช้ หรือเป็นหมวดระบบ)', 400);
    }
    return category;
  }
}
