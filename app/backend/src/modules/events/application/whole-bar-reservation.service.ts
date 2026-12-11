import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { Reservation, WholeBarWrite } from '@bar/contracts';
import type { IEventRecord } from '../domain/events.types.js';
import type { IBookingWindow, ILockedReservation } from '../domain/reservations.types.js';
import { IEventRepository } from '../domain/ports/event.repository.port.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import { nightNotFree, reservationNotFound, reservationNotOpen } from './reservation-errors.js';
import { toConflictData, toReservation, wholeBarFields, wholeBarWindow } from './reservation-fields.js';

// The CMS list is shared with managers, so the title never carries the guest's name (BRIEF-103 P-4).
const PRIVATE_EVENT_TITLE = 'งานส่วนตัว';

/**
 * Whole bar entered by the owner (`event:manage`, BRIEF-100 P-1, P-3). Same transaction shape as seat
 * bookings: row lock (P-11) → the private event row (BRIEF-103 P-4) → night locks (P-6) → overlap reads →
 * save. A confirmed whole bar shows on the calendar as a `private` event that follows its times.
 */
@Injectable()
export class WholeBarReservationService {
  private readonly logger = new Logger(WholeBarReservationService.name);

  public constructor(
    private readonly reservationRepository: IReservationRepository,
    private readonly nightLock: IReservationNightLock,
    private readonly eventRepository: IEventRepository,
  ) {}

  public async create(input: WholeBarWrite): Promise<Reservation> {
    const id = await this.insertWholeBar(input);
    this.logger.log(`reservation.created id=${id} scope=whole_bar`);
    return await this.view(id);
  }

  /** The whole form; the overlap check leaves out the row itself (P-5). */
  public async update(id: string, input: WholeBarWrite): Promise<Reservation> {
    await this.updateWholeBar(id, input);
    return await this.view(id);
  }

  public async cancel(id: string): Promise<Reservation> {
    await this.cancelWholeBar(id);
    this.logger.log(`reservation.cancelled id=${id} scope=whole_bar`);
    return await this.view(id);
  }

  @Transactional()
  private async insertWholeBar(input: WholeBarWrite): Promise<string> {
    const window = wholeBarWindow(input);
    await this.verifyNightFree(window, null);
    const id = await this.reservationRepository.insert({
      scope: 'whole_bar',
      fields: wholeBarFields(input),
      tableSeatIds: [],
    });
    await this.insertPrivateEvent(id, window);
    return id;
  }

  @Transactional()
  private async updateWholeBar(id: string, input: WholeBarWrite): Promise<void> {
    await this.lockOpenWholeBar(id);
    const event = await this.eventRepository.lockByReservation(id);
    const window = wholeBarWindow(input);
    await this.verifyNightFree(window, id);
    await this.reservationRepository.update({ id, fields: wholeBarFields(input), tableSeatIds: null });
    await this.moveEvent(event, window);
  }

  @Transactional()
  private async cancelWholeBar(id: string): Promise<void> {
    await this.lockOpenWholeBar(id);
    const event = await this.eventRepository.lockByReservation(id);
    await this.reservationRepository.markCancelled(id);
    await this.cancelEvent(event);
  }

  private async insertPrivateEvent(reservationId: string, window: IBookingWindow): Promise<void> {
    await this.eventRepository.insertPrivate({
      reservationId,
      title: PRIVATE_EVENT_TITLE,
      startsAt: window.startsAt,
      endsAt: window.endsAt,
    });
  }

  /** A booking entered before E④ has no private event: nothing to move or cancel, and no backfill (P-4). */
  private async moveEvent(event: IEventRecord | null, window: IBookingWindow): Promise<void> {
    if (!event) return;
    await this.eventRepository.moveTimes(event.id, window);
  }

  private async cancelEvent(event: IEventRecord | null): Promise<void> {
    if (!event) return;
    await this.eventRepository.markCancelled(event.id);
  }

  /** P-3: a seat row is not found on the owner's whole-bar routes. */
  private async lockOpenWholeBar(id: string): Promise<ILockedReservation> {
    const locked = await this.reservationRepository.lockById(id);
    if (!locked || locked.scope !== 'whole_bar') throw reservationNotFound();
    if (locked.status !== 'booked') throw reservationNotOpen();
    return locked;
  }

  /**
   * I-1 from the whole-bar side (P-5, PS6): any blocking booking in the window is listed back; a published
   * ticketed event blocks too, with an empty list (Field, 2026-12-11). Read under the night locks (P-6).
   */
  private async verifyNightFree(window: IBookingWindow, excludeId: string | null): Promise<void> {
    await this.nightLock.acquire(window);
    const overlapping = await this.reservationRepository.findOverlapping({ window, excludeId });
    if (overlapping.length > 0) throw nightNotFree(toConflictData(overlapping));
    if (await this.reservationRepository.overlapsPublishedTicketedEvent(window)) throw nightNotFree({ overlapping: [] });
  }

  private async view(id: string): Promise<Reservation> {
    const record = await this.reservationRepository.findById(id);
    if (!record) throw reservationNotFound();
    return toReservation(record);
  }
}
