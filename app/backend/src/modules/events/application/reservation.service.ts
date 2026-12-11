import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { Reservation, ReservationArriveResult, ReservationListQuery, ReservationSeatsWrite } from '@bar/contracts';
import type { IArrival, IArrivedBooking, IBookingWindow, ILockedReservation } from '../domain/reservations.types.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import { IVisitOpener } from '../domain/ports/visit-opener.port.js';
import {
  invalidSeats,
  nightTakenByWholeBar,
  releaseTooLate,
  reservationNotFound,
  reservationNotOpen,
  seatNotInBooking,
  wholeBarNeedsOwnerRoute,
} from './reservation-errors.js';
import { extendedRelease, isWithinReleaseLimit, seatFields, seatWindow, toReservation } from './reservation-fields.js';

/**
 * Staff seat bookings (E②, BRIEF-100). Every write runs in one transaction: row lock first (P-11),
 * then the night locks (P-6), then the I-1 overlap read and the save. Logs carry id + scope, never the phone.
 */
@Injectable()
export class ReservationService {
  private readonly logger = new Logger(ReservationService.name);

  public constructor(
    private readonly reservationRepository: IReservationRepository,
    private readonly nightLock: IReservationNightLock,
    private readonly visitOpener: IVisitOpener,
  ) {}

  public async list(query: ReservationListQuery): Promise<Reservation[]> {
    const records = await this.reservationRepository.list({ from: new Date(query.from), to: new Date(query.to) });
    return records.map((record) => toReservation(record));
  }

  public async create(input: ReservationSeatsWrite): Promise<Reservation> {
    const id = await this.insertSeatBooking(input);
    this.logger.log(`reservation.created id=${id} scope=seats`);
    return await this.view(id);
  }

  /** The whole form; the seat set is replaced and the purge date recomputed (P-9). */
  public async update(id: string, input: ReservationSeatsWrite): Promise<Reservation> {
    await this.updateSeatBooking(id, input);
    return await this.view(id);
  }

  /** Not idempotent: a retry adds the minutes again (P-12). */
  public async extend(id: string, minutes: number): Promise<Reservation> {
    await this.extendRelease(id, minutes);
    return await this.view(id);
  }

  public async cancel(id: string): Promise<Reservation> {
    await this.cancelSeatBooking(id);
    this.logger.log(`reservation.cancelled id=${id} scope=seats`);
    return await this.view(id);
  }

  /**
   * "ลูกค้ามาแล้ว" (P-8): one transaction opens the visit with the guest's name and marks the booking
   * arrived (either scope); `visit.opened` goes out after commit. A retry finds it arrived → not_pending (P-12).
   */
  public async arrive(id: string, arrival: IArrival): Promise<ReservationArriveResult> {
    const arrived = await this.markGuestArrived(id, arrival);
    await this.visitOpener.announceOpened(arrival.tableSeatId, arrived.visitId);
    this.logger.log(`reservation.arrived id=${id} scope=${arrived.scope}`);
    return await this.arrivalResult(id, arrived);
  }

  @Transactional()
  private async insertSeatBooking(input: ReservationSeatsWrite): Promise<string> {
    await this.verifySeats(input.tableSeatIds);
    const fields = seatFields(input);
    await this.verifyNoWholeBar(seatWindow(fields.startsAt, fields.releaseAt));
    return await this.reservationRepository.insert({ scope: 'seats', fields, tableSeatIds: input.tableSeatIds });
  }

  @Transactional()
  private async updateSeatBooking(id: string, input: ReservationSeatsWrite): Promise<void> {
    await this.lockOpenSeatBooking(id);
    await this.verifySeats(input.tableSeatIds);
    const fields = seatFields(input);
    await this.verifyNoWholeBar(seatWindow(fields.startsAt, fields.releaseAt));
    await this.reservationRepository.update({ id, fields, tableSeatIds: input.tableSeatIds });
  }

  @Transactional()
  private async extendRelease(id: string, minutes: number): Promise<void> {
    const locked = await this.lockOpenSeatBooking(id);
    const releaseAt = this.verifiedRelease(locked, minutes);
    await this.verifyNoWholeBar(seatWindow(locked.startsAt, releaseAt));
    await this.reservationRepository.saveReleaseAt(id, releaseAt);
  }

  @Transactional()
  private async cancelSeatBooking(id: string): Promise<void> {
    await this.lockOpenSeatBooking(id);
    await this.reservationRepository.markCancelled(id);
  }

  @Transactional()
  private async markGuestArrived(id: string, arrival: IArrival): Promise<IArrivedBooking> {
    const locked = await this.lockBooked(id);
    await this.verifyArrivalSeat(locked, arrival.tableSeatId);
    const visitId = await this.visitOpener.openReserved({
      tableSeatId: arrival.tableSeatId,
      guestLabel: locked.guestName,
      staffId: arrival.staffId,
    });
    await this.reservationRepository.markArrived(id, visitId);
    return { visitId, headcount: locked.headcount, scope: locked.scope };
  }

  /** P-3 / P-11: the row lock comes first; whole-bar rows belong to the owner routes. */
  private async lockOpenSeatBooking(id: string): Promise<ILockedReservation> {
    const locked = await this.lockBooked(id);
    if (locked.scope === 'whole_bar') throw wholeBarNeedsOwnerRoute();
    return locked;
  }

  private async lockBooked(id: string): Promise<ILockedReservation> {
    const locked = await this.reservationRepository.lockById(id);
    if (!locked) throw reservationNotFound();
    if (locked.status !== 'booked') throw reservationNotOpen();
    return locked;
  }

  /**
   * P-8: a seat booking arrives on one of its own seats, a whole bar on any seat; the seat must still be
   * active — checked here so a seat deactivated since the booking is a 400, not the visit module's 404.
   */
  private async verifyArrivalSeat(locked: ILockedReservation, tableSeatId: string): Promise<void> {
    if (locked.scope === 'seats' && !locked.seatIds.includes(tableSeatId)) throw seatNotInBooking();
    const [seat] = await this.reservationRepository.findSeats([tableSeatId]);
    if (!seat?.isActive) throw seatNotInBooking();
  }

  /** P-10a: every id must be a known, active seat. */
  private async verifySeats(tableSeatIds: string[]): Promise<void> {
    const seats = await this.reservationRepository.findSeats(tableSeatIds);
    if (seats.length === tableSeatIds.length && seats.every((seat) => seat.isActive)) return;
    throw invalidSeats();
  }

  /** I-1 from the seat side: no confirmed whole bar overlaps, read under the night locks (P-5, P-6). */
  private async verifyNoWholeBar(window: IBookingWindow): Promise<void> {
    await this.nightLock.acquire(window);
    if (await this.reservationRepository.overlapsWholeBar(window)) throw nightTakenByWholeBar();
  }

  private verifiedRelease(locked: ILockedReservation, minutes: number): Date {
    const releaseAt = extendedRelease(locked.startsAt, locked.releaseAt, minutes);
    if (!isWithinReleaseLimit(locked.startsAt, releaseAt)) throw releaseTooLate();
    return releaseAt;
  }

  private async arrivalResult(id: string, arrived: IArrivedBooking): Promise<ReservationArriveResult> {
    return { reservation: await this.view(id), visitId: arrived.visitId, headcount: arrived.headcount };
  }

  private async view(id: string): Promise<Reservation> {
    const record = await this.reservationRepository.findById(id);
    if (!record) throw reservationNotFound();
    return toReservation(record);
  }
}
