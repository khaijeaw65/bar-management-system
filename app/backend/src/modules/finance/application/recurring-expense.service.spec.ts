import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { IRecurringExpense, IRecurringExpenseWrite } from '../domain/finance.types.js';
import { IRecurringExpenseRepository } from '../domain/ports/recurring-expense.repository.port.js';
import { ExpenseCategoryService } from './expense-category.service.js';
import { FinanceTodayService } from './finance-today.service.js';
import { RecurringExpenseService } from './recurring-expense.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@nestjs-cls/transactional')>()),
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const CATEGORY = '33333333-3333-4333-8333-333333333333';

function fakeOf<T extends object>(prototype: T, members: Partial<T> = {}): T {
  return Object.assign(Object.create(prototype), members);
}

describe('RecurringExpenseService', () => {
  let stored: IRecurringExpense | null;
  let insert: Mock<(input: IRecurringExpenseWrite) => Promise<string>>;
  let end: Mock<(id: string, activeUntil: string) => Promise<void>>;
  let service: RecurringExpenseService;

  beforeEach(() => {
    stored = null;
    insert = vi.fn(async (input: IRecurringExpenseWrite) => {
      stored = {
        id: 'r-1',
        categoryId: input.categoryId,
        categoryName: 'ค่าเช่า',
        categoryDeleted: false,
        name: input.name,
        amount: input.amount,
        activeFrom: input.activeFrom,
        activeUntil: null,
        createdAt: new Date(),
      };
      return 'r-1';
    });
    end = vi.fn(async (_id: string, activeUntil: string) => {
      if (stored) stored.activeUntil = activeUntil;
    });
    const repository = fakeOf(IRecurringExpenseRepository.prototype, {
      insert,
      end,
      findById: vi.fn(async () => stored),
      lockById: vi.fn(async () => stored),
    });
    service = new RecurringExpenseService(
      repository,
      fakeOf(ExpenseCategoryService.prototype, { requireUsable: vi.fn().mockResolvedValue({ id: CATEGORY }) }),
      fakeOf(FinanceTodayService.prototype, { today: vi.fn().mockResolvedValue('2026-12-12') }),
    );
  });

  const body = { categoryId: CATEGORY, name: 'ค่าเช่า', amount: '25000.00', firstMonth: '2027-01' };

  it('starts a template on the 1st of its first month: next month is upcoming, this month active', async () => {
    await expect(service.create(body)).resolves.toMatchObject({ activeFrom: '2027-01-01', status: 'upcoming' });
    await expect(service.create({ ...body, firstMonth: '2026-12' })).resolves.toMatchObject({
      activeFrom: '2026-12-01',
      status: 'active',
    });
  });

  it('refuses a past first month with 400 and writes nothing', async () => {
    await expect(service.create({ ...body, firstMonth: '2026-11' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });
    expect(insert).not.toHaveBeenCalled();
  });

  it('ends an open template on the last day of this business month; a second end is 400; unknown is 404', async () => {
    await service.create({ ...body, firstMonth: '2026-12' });
    await expect(service.end('r-1')).resolves.toMatchObject({ activeUntil: '2026-12-31', status: 'ended' });
    await expect(service.end('r-1')).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    stored = null;
    await expect(service.end('r-x')).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
    expect(end).toHaveBeenCalledTimes(1);
  });
});
