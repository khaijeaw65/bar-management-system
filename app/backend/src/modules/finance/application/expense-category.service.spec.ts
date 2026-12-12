import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import type { IExpenseCategory, IExpenseCategoryPatch, ISoftDelete } from '../domain/finance.types.js';
import { IExpenseCategoryRepository } from '../domain/ports/expense-category.repository.port.js';
import { IRecurringExpenseRepository } from '../domain/ports/recurring-expense.repository.port.js';
import { ExpenseCategoryService } from './expense-category.service.js';
import { FinancePinService } from './finance-pin.service.js';
import type { IFinanceApproval } from './finance-service.types.js';
import { FinanceTodayService } from './finance-today.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@nestjs-cls/transactional')>()),
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const OWNER = '22222222-2222-4222-8222-222222222222';
const APPROVED_AT = new Date('2026-12-12T08:00:00.000Z');

function fakeOf<T extends object>(prototype: T, members: Partial<T> = {}): T {
  return Object.assign(Object.create(prototype), members);
}

class MemoryCategories extends IExpenseCategoryRepository {
  public readonly rows = new Map<string, IExpenseCategory & { deleted: ISoftDelete | null }>();

  public async listLive(): Promise<IExpenseCategory[]> {
    return [...this.rows.values()].filter((row) => row.deleted === null);
  }

  public async findLiveById(id: string): Promise<IExpenseCategory | null> {
    const row = this.rows.get(id);
    return row && row.deleted === null ? row : null;
  }

  public async lockLiveById(id: string): Promise<IExpenseCategory | null> {
    return await this.findLiveById(id);
  }

  public async insert(name: string): Promise<IExpenseCategory> {
    const row = { id: `c-${this.rows.size + 1}`, name, sortOrder: this.rows.size + 1, isActive: true, isSystem: false, deleted: null };
    this.rows.set(row.id, row);
    return row;
  }

  public async update(id: string, patch: IExpenseCategoryPatch): Promise<IExpenseCategory> {
    const row = this.rows.get(id);
    if (!row) throw new Error('missing');
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.isActive !== undefined) row.isActive = patch.isActive;
    return row;
  }

  public async softDelete(input: ISoftDelete): Promise<void> {
    const row = this.rows.get(input.id);
    if (row) row.deleted = input;
  }
}

describe('ExpenseCategoryService', () => {
  let categories: MemoryCategories;
  let endOpen: Mock<(categoryId: string, activeUntil: string) => Promise<void>>;
  let approve: Mock<(callerId: string, pin: string) => Promise<IFinanceApproval>>;
  let audits: AuditRecord[];
  let service: ExpenseCategoryService;

  beforeEach(async () => {
    categories = new MemoryCategories();
    await categories.insert('ค่าซ่อม');
    const system = await categories.insert('วัตถุดิบไม่นับสต็อก');
    const stored = categories.rows.get(system.id);
    if (stored) stored.isSystem = true;
    endOpen = vi.fn<(categoryId: string, activeUntil: string) => Promise<void>>().mockResolvedValue(undefined);
    approve = vi
      .fn<(callerId: string, pin: string) => Promise<IFinanceApproval>>()
      .mockResolvedValue({ approvedBy: OWNER, approvedAt: APPROVED_AT });
    audits = [];
    service = new ExpenseCategoryService(
      categories,
      fakeOf(IRecurringExpenseRepository.prototype, { endOpenOfCategory: endOpen }),
      fakeOf(FinancePinService.prototype, { approve }),
      fakeOf(FinanceTodayService.prototype, { today: vi.fn().mockResolvedValue('2026-12-12') }),
      fakeOf(AuditLogService.prototype, { record: vi.fn(async (record: AuditRecord) => void audits.push(record)) }),
    );
  });

  it('renames and deactivates a category; the system category answers 409 SYSTEM_CATEGORY', async () => {
    await expect(service.update('c-1', { name: 'ค่าซ่อมบำรุง' })).resolves.toMatchObject({ name: 'ค่าซ่อมบำรุง' });
    await expect(service.update('c-1', { isActive: false })).resolves.toMatchObject({ isActive: false });
    await expect(service.update('c-2', { name: 'x' })).rejects.toMatchObject({ code: 'SYSTEM_CATEGORY', status: 409 });
    await expect(service.update('nope', { name: 'x' })).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });

  it('deletes with a PIN: soft delete by the caller, open templates end today, one audit row', async () => {
    await service.remove({ id: 'c-1', pin: '1234', callerId: OWNER });
    expect(categories.rows.get('c-1')?.deleted).toEqual({ id: 'c-1', deletedBy: OWNER, deletedAt: APPROVED_AT });
    expect(endOpen).toHaveBeenCalledWith('c-1', '2026-12-12');
    expect(audits).toEqual([
      {
        entity: 'expense_category',
        entityId: 'c-1',
        action: 'UPDATE',
        changedFields: {
          deleted_at: { from: null, to: APPROVED_AT.toISOString() },
          approved_by: { from: null, to: OWNER },
        },
      },
    ]);
  });

  it('checks 404 then system before asking for the PIN', async () => {
    await expect(service.remove({ id: 'nope', pin: '1234', callerId: OWNER })).rejects.toMatchObject({ status: 404 });
    await expect(service.remove({ id: 'c-2', pin: '1234', callerId: OWNER })).rejects.toMatchObject({
      code: 'SYSTEM_CATEGORY',
    });
    expect(approve).not.toHaveBeenCalled();
  });

  it('writes nothing when the PIN is refused', async () => {
    approve.mockRejectedValueOnce(Object.assign(new Error('PIN'), { code: 'PIN_INVALID' }));
    await expect(service.remove({ id: 'c-1', pin: '9999', callerId: OWNER })).rejects.toMatchObject({ code: 'PIN_INVALID' });
    expect(categories.rows.get('c-1')?.deleted).toBeNull();
    expect(endOpen).not.toHaveBeenCalled();
    expect(audits).toEqual([]);
  });

  it('allows only a live, active, non-system category for writes', async () => {
    await expect(service.requireUsable('c-1')).resolves.toMatchObject({ id: 'c-1' });
    await service.update('c-1', { isActive: false });
    for (const id of ['c-1', 'c-2', 'nope']) {
      await expect(service.requireUsable(id)).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    }
  });
});
