import type { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { QueryFailedError } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupplierNameTakenError } from '../../domain/supplier.errors.js';
import { SupplierTypeormRepository } from './supplier.typeorm-repository.js';

const NOW = new Date('2026-12-11T10:00:00.000Z');
const LATER = new Date('2026-12-11T10:05:00.000Z');
const SUPPLIER_ID = '11111111-1111-4111-8111-111111111111';

const FIELDS = {
  name: 'เจริญผล ลิคเคอร์',
  contactName: 'เอ็ม',
  phone: null,
  lineId: '@charoenphol-sales',
  creditDays: 30,
  note: null,
};

describe('SupplierTypeormRepository', () => {
  let repository: SupplierTypeormRepository;
  let ormRepo: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    findOneOrFail: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    ormRepo = {
      create: vi.fn((val) => ({ id: SUPPLIER_ID, createdAt: NOW, updatedAt: NOW, ...val })),
      save: vi.fn(async (val) => val),
      findOne: vi.fn(),
      findOneOrFail: vi.fn(),
      find: vi.fn(),
    };
    const txHost = { tx: { getRepository: vi.fn().mockReturnValue(ormRepo) } };
    repository = new SupplierTypeormRepository(
      txHost as unknown as TransactionHost<TransactionalAdapterTypeOrm>,
    );
  });

  it('inserts an active supplier and returns the re-read stored row', async () => {
    const stored = { id: SUPPLIER_ID, ...FIELDS, isActive: true, createdAt: NOW, updatedAt: LATER };
    ormRepo.findOneOrFail.mockResolvedValueOnce(stored);

    const created = await repository.insert(FIELDS);
    expect(created).toEqual(stored);
  });

  it('translates 23505 on uq_supplier_name_active to SupplierNameTakenError on insert and update', async () => {
    const dup = new QueryFailedError(
      'INSERT INTO supplier',
      [],
      Object.assign(new Error('duplicate'), { code: '23505', constraint: 'uq_supplier_name_active' }),
    );
    ormRepo.save.mockRejectedValueOnce(dup);
    await expect(repository.insert(FIELDS)).rejects.toBeInstanceOf(SupplierNameTakenError);

    ormRepo.findOneOrFail.mockResolvedValueOnce({ id: SUPPLIER_ID, ...FIELDS, isActive: true, createdAt: NOW, updatedAt: NOW });
    ormRepo.save.mockRejectedValueOnce(dup);
    await expect(repository.update(SUPPLIER_ID, FIELDS)).rejects.toBeInstanceOf(SupplierNameTakenError);
  });

  it('archives a supplier and returns the stored inactive row', async () => {
    const existing = { id: SUPPLIER_ID, ...FIELDS, isActive: true, createdAt: NOW, updatedAt: NOW };
    const archived = { ...existing, isActive: false, updatedAt: LATER };
    ormRepo.findOneOrFail.mockResolvedValueOnce(existing).mockResolvedValueOnce(archived);

    const result = await repository.archive(SUPPLIER_ID);
    expect(result.isActive).toBe(false);
    expect(result.updatedAt).toEqual(LATER);
  });

  it('returns [] for findByIds([]) without querying', async () => {
    expect(await repository.findByIds([])).toEqual([]);
    expect(ormRepo.find).not.toHaveBeenCalled();
  });
});
