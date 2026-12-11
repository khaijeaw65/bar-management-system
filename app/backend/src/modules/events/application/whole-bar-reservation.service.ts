import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { Reservation, WholeBarWrite } from '@bar/contracts';
import type { IBookingWindow, ILockedReservation } from '../domain/reservations.types.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import { nightNotFree, reservationNotFound, reservationNotOpen } from './reservation-errors.js';
import { toConflictData, toReservation, wholeBarFields, wholeBarWindow } from './reservation-fields.js';

/**
 * Whole bar entered by the owner (`event:manage`, BRIEF-100 P-1, P-3). Same transaction shape as seat
 * bookings: row lock (P-11) → night locks (P-6) → overlap reads → save. The private event a confirmed
 * whole bar creates comes in E④.
 */
@Injectable()
export class WholeBarReservationService {
  private readonly logger = new Logger(WholeBarReservationService.name);

  public constructor(
    private readonly reservationRepository: IReservationRepository,
    private readonly nightLock: IReservationNightLock,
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
    await this.verifyNightFree(wholeBarWindow(input), null);
    return await this.reservationRepository.insert({
      scope: 'whole_bar',
      fields: wholeBarFields(input),
      tableSeatIds: [],
    });
  }

  @Transactional()
  private async updateWholeBar(id: string, input: WholeBarWrite): Promise<void> {
    await this.lockOpenWholeBar(id);
    await this.verifyNightFree(wholeBarWindow(input), id);
    await this.reservationRepository.update({ id, fields: wholeBarFields(input), tableSeatIds: null });
  }

  @Transactional()
  private async cancelWholeBar(id: string): Promise<void> {
    await this.lockOpenWholeBar(id);
    await this.reservationRepository.markCancelled(id);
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
