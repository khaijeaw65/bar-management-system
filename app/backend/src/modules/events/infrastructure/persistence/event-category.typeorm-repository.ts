import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { Repository } from 'typeorm';
import { EventCategoryNameTakenError } from '../../domain/events.errors.js';
import type { IEventCategory, IEventCategoryPatch } from '../../domain/events.types.js';
import { IEventCategoryRepository } from '../../domain/ports/event-category.repository.port.js';
import { EventCategoryEntity } from './event-category.entity.js';
import { EVENT_CATEGORY_LIST_LIMIT, isCategoryNameCollision } from './events.sql.js';

@Injectable()
export class EventCategoryTypeormRepository implements IEventCategoryRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async list(): Promise<IEventCategory[]> {
    const rows = await this.categories().find({
      order: { sortOrder: 'ASC', name: 'ASC', id: 'ASC' },
      take: EVENT_CATEGORY_LIST_LIMIT,
    });
    return rows.map((row) => this.toCategory(row));
  }

  public async findById(id: string): Promise<IEventCategory | null> {
    const row = await this.categories().findOne({ where: { id } });
    return row ? this.toCategory(row) : null;
  }

  public async lockById(id: string): Promise<IEventCategory | null> {
    const row = await this.categories().findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    return row ? this.toCategory(row) : null;
  }

  public async insert(name: string): Promise<IEventCategory> {
    const row = this.categories().create({ name, sortOrder: await this.nextSortOrder(), isActive: true });
    return this.toCategory(await this.saveNamed(row));
  }

  public async update(id: string, patch: IEventCategoryPatch): Promise<IEventCategory> {
    const row = await this.categories().findOneOrFail({ where: { id } });
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.sortOrder !== undefined) row.sortOrder = patch.sortOrder;
    if (patch.isActive !== undefined) row.isActive = patch.isActive;
    return this.toCategory(await this.saveNamed(row));
  }

  private categories(): Repository<EventCategoryEntity> {
    return this.txHost.tx.getRepository(EventCategoryEntity);
  }

  private async nextSortOrder(): Promise<number> {
    const rows: Array<{ next: number }> = await this.txHost.tx.query(
      `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM event_category`,
    );
    return Number(rows[0]?.next);
  }

  // A 23505 aborts the transaction; the typed error leaves it and the caller translates (NEST-55).
  private async saveNamed(row: EventCategoryEntity): Promise<EventCategoryEntity> {
    try {
      return await this.categories().save(row);
    } catch (error) {
      if (isCategoryNameCollision(error)) throw new EventCategoryNameTakenError();
      throw error;
    }
  }

  private toCategory(row: EventCategoryEntity): IEventCategory {
    return { id: row.id, name: row.name, sortOrder: row.sortOrder, isActive: row.isActive };
  }
}
