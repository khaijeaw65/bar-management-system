import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EventCategoryNameTakenError } from '../domain/events.errors.js';
import type { IEventCategory, IEventCategoryPatch } from '../domain/events.types.js';
import { IEventCategoryRepository } from '../domain/ports/event-category.repository.port.js';
import { EventCategoryService } from './event-category.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

/** Mirrors uq_event_category_name_active: lower(trim(name)) unique among active rows. */
class MemoryCategoryRepository extends IEventCategoryRepository {
  public readonly rows = new Map<string, IEventCategory>();
  private nextId = 1;

  public async list(): Promise<IEventCategory[]> {
    return [...this.rows.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  public async findById(id: string): Promise<IEventCategory | null> {
    return this.rows.get(id) ?? null;
  }

  public async lockById(id: string): Promise<IEventCategory | null> {
    return this.rows.get(id) ?? null;
  }

  public async insert(name: string): Promise<IEventCategory> {
    const next = Math.max(0, ...[...this.rows.values()].map((row) => row.sortOrder)) + 1;
    const created = { id: `cat-${this.nextId++}`, name, sortOrder: next, isActive: true };
    this.assertUnique(created);
    this.rows.set(created.id, created);
    return created;
  }

  public async update(id: string, patch: IEventCategoryPatch): Promise<IEventCategory> {
    const current = this.rows.get(id);
    if (!current) throw new Error('missing');
    const updated = {
      id,
      name: patch.name ?? current.name,
      sortOrder: patch.sortOrder ?? current.sortOrder,
      isActive: patch.isActive ?? current.isActive,
    };
    this.assertUnique(updated);
    this.rows.set(id, updated);
    return updated;
  }

  private assertUnique(candidate: IEventCategory): void {
    if (!candidate.isActive) return;
    const key = candidate.name.trim().toLowerCase();
    const clash = [...this.rows.values()].some(
      (row) => row.id !== candidate.id && row.isActive && row.name.trim().toLowerCase() === key,
    );
    if (clash) throw new EventCategoryNameTakenError();
  }
}

describe('EventCategoryService', () => {
  let repository: MemoryCategoryRepository;
  let service: EventCategoryService;

  beforeEach(async () => {
    repository = new MemoryCategoryRepository();
    service = new EventCategoryService(repository);
    await repository.insert('Live');
  });

  it('appends a new category after the highest sort order', async () => {
    expect(await service.create({ name: 'Acoustic' })).toMatchObject({ name: 'Acoustic', sortOrder: 2, isActive: true });
  });

  it('turns an active name clash into 409 EVENT_CATEGORY_NAME_TAKEN', async () => {
    await expect(service.create({ name: 'live' })).rejects.toMatchObject({
      code: 'EVENT_CATEGORY_NAME_TAKEN',
      status: 409,
    });
  });

  it('lets an inactive name be reused, and refuses to reactivate onto it', async () => {
    const first = await service.create({ name: 'Acoustic' });
    await service.update(first.id, { isActive: false });
    await service.create({ name: 'ACOUSTIC' });
    await expect(service.update(first.id, { isActive: true })).rejects.toMatchObject({
      code: 'EVENT_CATEGORY_NAME_TAKEN',
    });
  });

  it('changes only the fields a PATCH sends', async () => {
    const category = await service.create({ name: 'Acoustic' });
    expect(await service.update(category.id, { sortOrder: 9 })).toEqual({ ...category, sortOrder: 9 });
  });

  it('answers 404 for an unknown id', async () => {
    await expect(service.update('nope', { name: 'X' })).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });
});
