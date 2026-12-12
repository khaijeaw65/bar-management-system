import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { ConfirmSeatRequest, Reservation, ReservationScope } from '@bar/contracts';
import type { ILockedReservation } from '../domain/reservations.types.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { IReservationPaymentRepository } from '../domain/ports/reservation-payment.repository.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import {
  invalidSeats,
  nightTakenByWholeBar,
  releaseNotAfterStart,
  releaseTooLate,
  reservationNotFound,
  reservationNotOpen,
  wholeBarNeedsOwnerRoute,
} from './reservation-errors.js';
import { isPositiveAmount, isWithinReleaseLimit, seatWindow, toReservation } from './reservation-fields.js';

/**
 * Staff turn a guest's table request into a booking, or decline it (E④, BRIEF-103 P-1, P-2, P-6). One transaction:
 * row lock → scope → status → release → seats → night locks → whole-bar overlap → write. Nothing leaves the
 * transaction (no external call, no emit); logs carry id + scope, never a name or phone (P-7).
 */
@Injectable()
export class ReservationConfirmService {
  private readonly logger = new Logger(ReservationConfirmService.name);

  public constructor(
    private readonly reservationRepository: IReservationRepository,
    private readonly paymentRepository: IReservationPaymentRepository,
    private readonly nightLock: IReservationNightLock,
  ) {}

  public async confirm(id: string, input: ConfirmSeatRequest): Promise<Reservation> {
    await this.confirmSeatRequest(id, input);
    this.logger.log(`reservation.confirmed id=${id} scope=seats`);
    return await this.view(id);
  }

  /** A seat or whole-bar request alike: status only, no money and no event (P-1). */
  public async decline(id: string): Promise<Reservation> {
    const scope = await this.declineRequest(id);
    this.logger.log(`reservation.declined id=${id} scope=${scope}`);
    return await this.view(id);
  }

  @Transactional()
  private async confirmSeatRequest(id: string, input: ConfirmSeatRequest): Promise<void> {
    const locked = await this.lockExisting(id);
    if (locked.scope === 'whole_bar') throw wholeBarNeedsOwnerRoute();
    this.verifyRequested(locked);
    const releaseAt = this.verifiedRelease(locked, input.releaseAt);
    await this.verifySeats(input.tableSeatIds);
    await this.verifyNightFree(locked, releaseAt);
    await this.reservationRepository.confirmSeats({ id, releaseAt, tableSeatIds: input.tableSeatIds });
    await this.writePendingDeposit(id, input.depositAmount);
  }

  @Transactional()
  private async declineRequest(id: string): Promise<ReservationScope> {
    const locked = await this.lockRequested(id);
    await this.reservationRepository.markDeclined(id);
    return locked.scope;
  }

  private async lockRequested(id: string): Promise<ILockedReservation> {
    const locked = await this.lockExisting(id);
    this.verifyRequested(locked);
    return locked;
  }

  private async lockExisting(id: string): Promise<ILockedReservation> {
    const locked = await this.reservationRepository.lockById(id);
    if (!locked) throw reservationNotFound();
    return locked;
  }

  private verifyRequested(locked: ILockedReservation): void {
    if (locked.status !== 'requested') throw reservationNotOpen();
  }

  /** P-2: the release comes after the booking time and at most 12 h after it; `null` keeps the start as the window. */
  private verifiedRelease(locked: ILockedReservation, releaseInput: string | null): Date | null {
    if (releaseInput === null) return null;
    const releaseAt = new Date(releaseInput);
    if (releaseAt.getTime() <= locked.startsAt.getTime()) throw releaseNotAfterStart();
    if (!isWithinReleaseLimit(locked.startsAt, releaseAt)) throw releaseTooLate();
    return releaseAt;
  }

  /** I-1 (P-6): every id a known, active seat. */
  private async verifySeats(tableSeatIds: string[]): Promise<void> {
    const seats = await this.reservationRepository.findSeats(tableSeatIds);
    if (seats.length === tableSeatIds.length && seats.every((seat) => seat.isActive)) return;
    throw invalidSeats();
  }

  /** I-1 from the seat side: no confirmed whole bar overlaps, read under the night locks (P-6). */
  private async verifyNightFree(locked: ILockedReservation, releaseAt: Date | null): Promise<void> {
    const window = seatWindow(locked.startsAt, releaseAt);
    await this.nightLock.acquire(window);
    if (await this.reservationRepository.overlapsWholeBar(window)) throw nightTakenByWholeBar();
  }

  /** DR-039 step 1 (P-3): a deposit above ฿0 starts as a pending row; ฿0 writes nothing. */
  private async writePendingDeposit(reservationId: string, amount: string): Promise<void> {
    if (!isPositiveAmount(amount)) return;
    await this.paymentRepository.insertPending({ reservationId, kind: 'deposit', amount });
  }

  private async view(id: string): Promise<Reservation> {
    const record = await this.reservationRepository.findById(id);
    if (!record) throw reservationNotFound();
    return toReservation(record);
  }
}
