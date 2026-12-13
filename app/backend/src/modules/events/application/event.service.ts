import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { Event, EventKind, EventListQuery, EventWrite } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { blankToNull } from '../../../common/http/http-input.js';
import type {
  IAttachedPhoto,
  IEventFields,
  IEventRecord,
  IEventSaleFields,
  IEventView,
  IScheduledEvent,
} from '../domain/events.types.js';
import { IEventCategoryRepository } from '../domain/ports/event-category.repository.port.js';
import { IEventRepository } from '../domain/ports/event.repository.port.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { EventPhotoService } from './event-photo.service.js';
import { resolveSaleFields, verifyCapacityCoversSales } from './event-sale-fields.js';

/**
 * Event setup (E①, P-5, P-17). S3 work (poster attach / discard / release) runs outside the
 * transaction; the row lock, the checks and the save run inside it (P-10, NEST-55).
 */
@Injectable()
export class EventService {
  private readonly logger = new Logger(EventService.name);

  public constructor(
    private readonly eventRepository: IEventRepository,
    private readonly categoryRepository: IEventCategoryRepository,
    private readonly photoService: EventPhotoService,
    private readonly nightLock: IReservationNightLock,
  ) {}

  public async list(query: EventListQuery): Promise<Event[]> {
    const records = await this.eventRepository.list(query.status);
    return await Promise.all(records.map((record) => this.present(record)));
  }

  public async create(input: EventWrite): Promise<Event> {
    this.verifyNewPosterKey(input.posterKey);
    const id = randomUUID();
    const photo = await this.photoService.attachIfUpload(`events/${id}`, input.posterKey);
    await this.withPhoto(photo, () => this.insertEvent(id, input, photo));
    await this.photoService.release(photo?.tmpKey);
    return await this.view(id);
  }

  public async update(id: string, input: EventWrite): Promise<Event> {
    const photo = await this.photoService.attachIfUpload(`events/${id}`, input.posterKey);
    const replaced = await this.withPhoto(photo, () => this.saveEvent(id, input, photo));
    await this.photoService.release(photo?.tmpKey, replaced);
    return await this.view(id);
  }

  /** Publishing a published event changes nothing and returns it as it is. */
  public async publish(id: string): Promise<Event> {
    const isNewlyPublished = await this.publishLocked(id);
    this.logPublished(id, isNewlyPublished);
    return await this.view(id);
  }

  @Transactional()
  private async insertEvent(id: string, input: EventWrite, photo: IAttachedPhoto | null): Promise<void> {
    const fields = this.toFields(input, photo?.key ?? null, resolveSaleFields(input, null));
    await this.verifyCategory(fields.categoryId, null);
    await this.verifyNoWholeBarConflict(fields);
    await this.eventRepository.insert(id, fields);
  }

  /** Returns the old poster's key when this save replaced or removed it, for deletion after commit. */
  @Transactional()
  private async saveEvent(id: string, input: EventWrite, photo: IAttachedPhoto | null): Promise<string | null> {
    const locked = await this.getEditableEvent(id);
    this.verifyKindChange(locked, input.kind);
    const posterKey = this.photoService.nextKey(input.posterKey, locked.posterKey, photo);
    const fields = this.toFields(input, posterKey, resolveSaleFields(input, locked));
    await this.verifyCapacity(id, fields.capacity);
    await this.verifyCategory(fields.categoryId, locked.categoryId);
    await this.verifyNoWholeBarConflict(fields);
    await this.eventRepository.update(id, fields);
    return locked.posterKey !== null && locked.posterKey !== fields.posterKey ? locked.posterKey : null;
  }

  @Transactional()
  private async publishLocked(id: string): Promise<boolean> {
    const locked = await this.getEditableEvent(id);
    if (locked.status === 'published') return false;
    await this.verifyNoWholeBarConflict(locked);
    await this.eventRepository.markPublished(id);
    return true;
  }

  private async withPhoto<T>(photo: IAttachedPhoto | null, write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      await this.photoService.discard(photo);
      throw error;
    }
  }

  /** A new event has no poster yet, so only a `tmp/` upload can be attached (P-5). */
  private verifyNewPosterKey(posterKey: string | null): void {
    if (posterKey && !this.photoService.isTmpKey(posterKey)) throw this.photoService.foreignImageKey();
  }

  /** P-17: `private` rows (E④) and `cancelled` rows are not edited or published in E①. */
  private async getEditableEvent(id: string): Promise<IEventRecord> {
    const locked = await this.eventRepository.lockById(id);
    if (!locked) throw new DomainException('NOT_FOUND', 'ไม่พบอีเวนต์', 404);
    if (locked.kind === 'private' || locked.status === 'cancelled') {
      throw new DomainException('INVALID_STATE_TRANSITION', 'แก้ไขหรือเผยแพร่อีเวนต์นี้ไม่ได้', 409);
    }
    return locked;
  }

  private verifyKindChange(locked: IEventRecord, kind: EventKind): void {
    if (locked.status !== 'published' || locked.kind === kind) return;
    throw new DomainException('INVALID_STATE_TRANSITION', 'เปลี่ยนประเภทของอีเวนต์ที่เผยแพร่แล้วไม่ได้', 409);
  }

  /**
   * BRIEF-140 P-4: counted after `getEditableEvent` locked the row — the lock a ticket hold takes too (I-2),
   * so no hold can land between this check and the save.
   */
  private async verifyCapacity(id: string, capacity: number | null): Promise<void> {
    if (capacity === null) return;
    verifyCapacityCoversSales(capacity, await this.eventRepository.ticketCounts(id));
  }

  /** An active category, or the event's unchanged one even if it was deactivated since (P-5). */
  private async verifyCategory(categoryId: string | null, storedCategoryId: string | null): Promise<void> {
    if (categoryId === null || categoryId === storedCategoryId) return;
    const category = await this.categoryRepository.findById(categoryId);
    if (category?.isActive) return;
    throw new DomainException('VALIDATION_ERROR', 'ไม่พบหมวดอีเวนต์ หรือหมวดนี้ปิดใช้แล้ว', 400);
  }

  /**
   * PS4: a ticketed event cannot overlap a confirmed whole-bar booking. The date locks (P-6) make this
   * check and a concurrent whole-bar write see each other; taken after the event row lock (P-11).
   */
  private async verifyNoWholeBarConflict(event: IScheduledEvent): Promise<void> {
    if (event.kind !== 'ticketed') return;
    await this.nightLock.acquire(event);
    if (!(await this.eventRepository.overlapsWholeBarBooking(event))) return;
    throw new DomainException('RESERVATION_CONFLICT', 'คืนนั้นมีการเหมาร้านแล้ว — ขายตั๋วไม่ได้', 409);
  }

  private logPublished(id: string, isNewlyPublished: boolean): void {
    if (isNewlyPublished) this.logger.log(`event.published eventId=${id}`);
  }

  private toFields(input: EventWrite, posterKey: string | null, sale: IEventSaleFields): IEventFields {
    return {
      kind: input.kind,
      categoryId: input.categoryId,
      title: input.title,
      posterKey,
      description: blankToNull(input.description),
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      performer: blankToNull(input.performer),
      performerFee: input.performerFee,
      ticketPrice: sale.ticketPrice,
      earlyBirdPrice: sale.earlyBirdPrice,
      earlyBirdUntil: sale.earlyBirdUntil,
      capacity: sale.capacity,
      maxPerOrder: sale.maxPerOrder,
      maxPerPhone: sale.maxPerPhone,
    };
  }

  private async view(id: string): Promise<Event> {
    const record = await this.eventRepository.findById(id);
    if (!record) throw new DomainException('NOT_FOUND', 'ไม่พบอีเวนต์', 404);
    return await this.present(record);
  }

  private async present(record: IEventView): Promise<Event> {
    return {
      id: record.id,
      kind: record.kind,
      categoryId: record.categoryId,
      categoryName: record.categoryName,
      title: record.title,
      posterKey: record.posterKey,
      posterUrl: await this.photoService.urlFor(record.posterKey),
      description: record.description,
      startsAt: record.startsAt.toISOString(),
      endsAt: record.endsAt.toISOString(),
      performer: record.performer,
      performerFee: record.performerFee,
      status: record.status,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      ticketPrice: record.ticketPrice,
      earlyBirdPrice: record.earlyBirdPrice,
      earlyBirdUntil: record.earlyBirdUntil === null ? null : record.earlyBirdUntil.toISOString(),
      capacity: record.capacity,
      maxPerOrder: record.maxPerOrder,
      maxPerPhone: record.maxPerPhone,
      ticketsSold: record.ticketCounts.sold,
      ticketsHeld: record.ticketCounts.held,
    };
  }
}
