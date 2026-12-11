import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { ReservationRequestWrite } from '@bar/contracts';
import { businessDate } from '../../../common/business-date.js';
import type { IBookingWindow, INewReservationRequest, IReservationFields } from '../domain/reservations.types.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import { IVenueBookingSettings } from '../domain/ports/venue-booking-settings.port.js';
import { isBeyondHorizon } from './booking-horizon.js';
import { nightTakenByWholeBar, reservationBeyondHorizon } from './reservation-errors.js';
import { requestFields, requestWindow } from './reservation-fields.js';

/**
 * The transaction of a guest request (BRIEF-101 P-4): night locks first (BRIEF-100 P-6), then the horizon
 * and the confirmed-whole-bar overlap, then the `requested` row. Split from ReservationRequestService so the
 * bot check and the limits stay outside the transaction (NEST-55, INT-5).
 */
@Injectable()
export class ReservationRequestWriter {
  public constructor(
    private readonly reservationRepository: IReservationRepository,
    private readonly nightLock: IReservationNightLock,
    private readonly bookingSettings: IVenueBookingSettings,
  ) {}

  /** `receivedAt` is the request time: the horizon is counted from it and it is the consent time. */
  @Transactional()
  public async insert(input: ReservationRequestWrite, receivedAt: Date): Promise<string> {
    const fields = requestFields(input);
    await this.nightLock.acquire(requestWindow(fields));
    await this.verifyWithinHorizon(fields, receivedAt);
    await this.verifyNoWholeBar(requestWindow(fields));
    return await this.reservationRepository.insertRequest(this.toNewRequest(input, fields, receivedAt));
  }

  private async verifyWithinHorizon(fields: IReservationFields, receivedAt: Date): Promise<void> {
    const cutoff = await this.bookingSettings.businessDayCutoff();
    const { bookingHorizonMonths } = await this.bookingSettings.bookingSettings();
    const target = businessDate(fields.startsAt, cutoff);
    if (isBeyondHorizon(target, businessDate(receivedAt, cutoff), bookingHorizonMonths)) throw reservationBeyondHorizon();
  }

  private toNewRequest(input: ReservationRequestWrite, fields: IReservationFields, receivedAt: Date): INewReservationRequest {
    return { scope: input.scope, fields, consentAt: receivedAt };
  }

  /** PS5 / R14: only a confirmed (`booked` / `arrived`) whole bar blocks; a `requested` one does not. */
  private async verifyNoWholeBar(window: IBookingWindow): Promise<void> {
    if (await this.reservationRepository.overlapsWholeBar(window)) throw nightTakenByWholeBar();
  }
}
