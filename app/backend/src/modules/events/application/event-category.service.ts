import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { CreateEventCategory, UpdateEventCategory } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { EventCategoryNameTakenError } from '../domain/events.errors.js';
import type { IEventCategory } from '../domain/events.types.js';
import { IEventCategoryRepository } from '../domain/ports/event-category.repository.port.js';

@Injectable()
export class EventCategoryService {
  public constructor(private readonly categoryRepository: IEventCategoryRepository) {}

  public async list(): Promise<IEventCategory[]> {
    return await this.categoryRepository.list();
  }

  // The name clash is translated after the failed transaction has rolled back (NEST-55, P-11).
  public async create(input: CreateEventCategory): Promise<IEventCategory> {
    try {
      return await this.insertCategory(input.name);
    } catch (error) {
      throw this.translateNameClash(error);
    }
  }

  public async update(id: string, input: UpdateEventCategory): Promise<IEventCategory> {
    try {
      return await this.saveCategory(id, input);
    } catch (error) {
      throw this.translateNameClash(error);
    }
  }

  @Transactional()
  private async insertCategory(name: string): Promise<IEventCategory> {
    return await this.categoryRepository.insert(name);
  }

  @Transactional()
  private async saveCategory(id: string, input: UpdateEventCategory): Promise<IEventCategory> {
    await this.getLockedCategory(id);
    return await this.categoryRepository.update(id, {
      name: input.name,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    });
  }

  private async getLockedCategory(id: string): Promise<IEventCategory> {
    const category = await this.categoryRepository.lockById(id);
    if (!category) throw new DomainException('NOT_FOUND', 'ไม่พบหมวดอีเวนต์', 404);
    return category;
  }

  private translateNameClash(error: unknown): unknown {
    if (error instanceof EventCategoryNameTakenError) {
      return new DomainException('EVENT_CATEGORY_NAME_TAKEN', 'มีหมวดชื่อนี้แล้ว', 409);
    }
    return error;
  }
}
