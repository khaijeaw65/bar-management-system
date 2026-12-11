import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import type { ISupplier, ISupplierFields } from '../domain/purchasing.types.js';
import { SupplierNameTakenError } from '../domain/supplier.errors.js';
import { SupplierService } from './supplier.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const NOW = new Date('2026-12-11T10:00:00.000Z');
const LATER = new Date('2026-12-11T10:01:00.000Z');

class MemorySupplierRepository extends ISupplierRepository {
  public readonly rows = new Map<string, ISupplier>();
  private nextId = 1;

  public async insert(fields: ISupplierFields): Promise<ISupplier> {
    this.assertUniqueActiveName(fields.name, null);
    const created: ISupplier = {
      id: `sup-${this.nextId++}`,
      ...fields,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    };
    this.rows.set(created.id, created);
    return created;
  }

  public async findById(id: string): Promise<ISupplier | null> {
    return this.rows.get(id) ?? null;
  }

  public async findByIds(ids: readonly string[]): Promise<ISupplier[]> {
    return ids.flatMap((id) => {
      const row = this.rows.get(id);
      return row ? [row] : [];
    });
  }

  public async lockById(id: string): Promise<ISupplier | null> {
    return this.rows.get(id) ?? null;
  }

  public async update(id: string, fields: ISupplierFields): Promise<ISupplier> {
    const current = this.rows.get(id);
    if (!current) throw new Error('missing');
    if (current.isActive) this.assertUniqueActiveName(fields.name, id);
    const updated: ISupplier = { ...current, ...fields, updatedAt: LATER };
    this.rows.set(id, updated);
    return updated;
  }

  public async archive(id: string): Promise<ISupplier> {
    const current = this.rows.get(id);
    if (!current) throw new Error('missing');
    const archived: ISupplier = { ...current, isActive: false, updatedAt: LATER };
    this.rows.set(id, archived);
    return archived;
  }

  public async listActive(): Promise<ISupplier[]> {
    return [...this.rows.values()]
      .filter((s) => s.isActive)
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  }

  private assertUniqueActiveName(name: string, excludeId: string | null): void {
    const key = name.trim().toLowerCase();
    for (const row of this.rows.values()) {
      if (row.isActive && row.id !== excludeId && row.name.trim().toLowerCase() === key) {
        throw new SupplierNameTakenError();
      }
    }
  }
}

const INPUT = {
  name: 'เจริญผล ลิคเคอร์',
  contactName: 'เอ็ม',
  phone: null,
  lineId: '@charoenphol-sales',
  creditDays: 30,
  note: null,
};

describe('SupplierService', () => {
  let repo: MemorySupplierRepository;
  let service: SupplierService;

  beforeEach(() => {
    repo = new MemorySupplierRepository();
    service = new SupplierService(repo);
  });

  it('creates, updates, lists active sorted, and archives idempotently', async () => {
    const b = await service.create({ ...INPUT, name: 'ข' });
    const a = await service.create({ ...INPUT, name: 'ก' });
    expect((await service.list()).map((s) => s.name)).toEqual(['ก', 'ข']);

    const updated = await service.update(a.id, { ...INPUT, name: 'ก', creditDays: 7 });
    expect(updated.creditDays).toBe(7);

    const archived1 = await service.archive(a.id);
    expect(archived1.isActive).toBe(false);
    const archived2 = await service.archive(a.id);
    expect(archived2).toEqual(archived1);
    expect((await service.list()).map((s) => s.id)).toEqual([b.id]);
  });

  it('translates SupplierNameTakenError to 409 SUPPLIER_NAME_TAKEN on create and update', async () => {
    await service.create(INPUT);
    await expect(service.create({ ...INPUT, name: ' เจริญผล ลิคเคอร์ ' })).rejects.toMatchObject({
      code: 'SUPPLIER_NAME_TAKEN',
      status: 409,
    });

    const second = await service.create({ ...INPUT, name: 'ช้างทอง' });
    await expect(service.update(second.id, INPUT)).rejects.toMatchObject({
      code: 'SUPPLIER_NAME_TAKEN',
      status: 409,
    });
  });

  it('throws 404 NOT_FOUND on update or archive of unknown id', async () => {
    await expect(service.update('missing', INPUT)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
    await expect(service.archive('missing')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
  });
});
