import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import type {
  IExpense,
  IManualExpenseRow,
  IRecurringExpense,
  ISoftDelete,
  ISourcedExpenseRow,
} from '../domain/finance.types.js';
import { IExpenseListQuery } from '../domain/ports/expense-list.query.port.js';
import { IExpenseRepository } from '../domain/ports/expense.repository.port.js';
import { ExpenseCategoryService } from './expense-category.service.js';
import { ExpenseService } from './expense.service.js';
import { FinancePinService } from './finance-pin.service.js';
import type { IFinanceApproval } from './finance-service.types.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@nestjs-cls/transactional')>()),
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const OWNER = '22222222-2222-4222-8222-222222222222';
const APPROVED_AT = new Date('2026-12-12T08:00:00.000Z');

function fakeOf<T extends object>(prototype: T, members: Partial<T> = {}): T {
  return Object.assign(Object.create(prototype), members);
}

function manual(id: string, incurredOn: string, createdAt: string): IManualExpenseRow {
  return {
    id,
    categoryId: 'c-1',
    categoryName: 'ค่าน้ำค่าไฟ',
    categoryDeleted: false,
    amount: '100.00',
    incurredOn,
    note: null,
    createdAt: new Date(createdAt),
  };
}

function template(id: string, activeFrom: string, activeUntil: string | null): IRecurringExpense {
  return {
    id,
    categoryId: 'c-2',
    categoryName: 'ค่าเช่า',
    categoryDeleted: true,
    name: `template ${id}`,
    amount: '25000.00',
    activeFrom,
    activeUntil,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

function sourced(
  source: ISourcedExpenseRow['source'],
  sourceRef: string,
  incurredOn: string,
  order: { createdAt: string; lineNo?: number },
): ISourcedExpenseRow {
  return {
    source,
    sourceRef,
    categoryId: 'c-3',
    categoryName: 'วัตถุดิบไม่นับสต็อก',
    categoryDeleted: false,
    amount: '50.00',
    incurredOn,
    label: sourceRef,
    createdAt: new Date(order.createdAt),
    lineNo: order.lineNo ?? 0,
  };
}

describe('ExpenseService', () => {
  let sourcedInMonth: Mock<() => Promise<ISourcedExpenseRow[]>>;
  let lockLiveById: Mock<(id: string) => Promise<IExpense | null>>;
  let softDelete: Mock<(input: ISoftDelete) => Promise<void>>;
  let approve: Mock<(callerId: string, pin: string) => Promise<IFinanceApproval>>;
  let audits: AuditRecord[];
  let service: ExpenseService;

  beforeEach(() => {
    lockLiveById = vi
      .fn<(id: string) => Promise<IExpense | null>>()
      .mockResolvedValue({ id: 'e-1', categoryId: 'c-1', source: 'manual' });
    softDelete = vi.fn<(input: ISoftDelete) => Promise<void>>().mockResolvedValue(undefined);
    approve = vi
      .fn<(callerId: string, pin: string) => Promise<IFinanceApproval>>()
      .mockResolvedValue({ approvedBy: OWNER, approvedAt: APPROVED_AT });
    audits = [];
    sourcedInMonth = vi.fn<() => Promise<ISourcedExpenseRow[]>>().mockResolvedValue([
      sourced('receipt', 'r-later-1', '2026-11-08', { createdAt: '2026-11-08T03:00:00.000Z', lineNo: 1 }),
      sourced('payroll', 'p-1st', '2026-11-01', { createdAt: '2026-11-02T03:00:00.000Z' }),
      sourced('event', 'e-1st', '2026-11-01', { createdAt: '2026-10-01T03:00:00.000Z' }),
      sourced('receipt', 'r-1st-2', '2026-11-01', { createdAt: '2026-11-01T03:00:00.000Z', lineNo: 2 }),
      sourced('receipt', 'r-1st-1', '2026-11-01', { createdAt: '2026-11-01T03:00:00.000Z', lineNo: 1 }),
      sourced('receipt', 'r-1st-new', '2026-11-01', { createdAt: '2026-11-01T09:00:00.000Z', lineNo: 1 }),
    ]);
    const repository = fakeOf(IExpenseRepository.prototype, {
      lockLiveById,
      findLiveById: lockLiveById,
      softDelete,
    });
    const listQuery = fakeOf(IExpenseListQuery.prototype, {
      manualInMonth: vi.fn().mockResolvedValue([
        manual('m-old', '2026-11-08', '2026-11-08T03:00:00.000Z'),
        manual('m-1st', '2026-11-01', '2026-11-01T03:00:00.000Z'),
        manual('m-new', '2026-11-30', '2026-11-30T03:00:00.000Z'),
      ]),
      templatesStartedBy: vi.fn().mockResolvedValue([
        template('t-open', '2026-01-01', null),
        template('t-ended', '2026-01-01', '2026-10-31'),
      ]),
      sourcedInMonth,
    });
    service = new ExpenseService(
      repository,
      listQuery,
      fakeOf(ExpenseCategoryService.prototype),
      fakeOf(FinancePinService.prototype, { approve }),
      fakeOf(AuditLogService.prototype, { record: vi.fn(async (record: AuditRecord) => void audits.push(record)) }),
    );
  });

  it('lists a month newest first, manual before recurring on the same day, counting templates only', async () => {
    const rows = await service.list({ month: '2026-11' });
    expect(rows.map((row) => [row.source, row.sourceRef, row.incurredOn])).toEqual([
      ['manual', 'm-new', '2026-11-30'],
      ['manual', 'm-old', '2026-11-08'],
      ['receipt', 'r-later-1', '2026-11-08'],
      ['manual', 'm-1st', '2026-11-01'],
      ['recurring', 't-open', '2026-11-01'],
      ['receipt', 'r-1st-new', '2026-11-01'],
      ['receipt', 'r-1st-1', '2026-11-01'],
      ['receipt', 'r-1st-2', '2026-11-01'],
      ['event', 'e-1st', '2026-11-01'],
      ['payroll', 'p-1st', '2026-11-01'],
    ]);
    expect(rows[4]).toMatchObject({ label: 'template t-open', categoryDeleted: true, amount: '25000.00' });
  });

  it('slices the merged month to 500 rows, newest first', async () => {
    sourcedInMonth.mockResolvedValue(
      Array.from({ length: 501 }, (_, index) =>
        sourced('payroll', `p-${index}`, '2026-11-02', { createdAt: '2026-11-02T03:00:00.000Z' }),
      ),
    );
    const rows = await service.list({ month: '2026-11' });
    expect(rows).toHaveLength(500);
    expect(rows[0]).toMatchObject({ source: 'manual', sourceRef: 'm-new' });
  });

  it('soft-deletes a manual expense after the PIN and writes one audit row', async () => {
    await service.remove({ id: 'e-1', pin: '1234', callerId: OWNER });
    expect(softDelete).toHaveBeenCalledWith({ id: 'e-1', deletedBy: OWNER, deletedAt: APPROVED_AT });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ entity: 'expense', entityId: 'e-1', action: 'UPDATE' });
  });

  it('answers 409 EXPENSE_NOT_MANUAL for another source and 404 for a missing row, before the PIN', async () => {
    lockLiveById.mockResolvedValue({ id: 'e-2', categoryId: 'c-1', source: 'event' });
    await expect(service.remove({ id: 'e-2', pin: '1234', callerId: OWNER })).rejects.toMatchObject({
      code: 'EXPENSE_NOT_MANUAL',
      status: 409,
    });
    lockLiveById.mockResolvedValue(null);
    await expect(service.remove({ id: 'e-3', pin: '1234', callerId: OWNER })).rejects.toMatchObject({ status: 404 });
    expect(approve).not.toHaveBeenCalled();
    expect(softDelete).not.toHaveBeenCalled();
  });
});
