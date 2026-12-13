import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import { ITicketHoldRepository } from '../domain/ports/ticket-hold.repository.port.js';
import type { IPurgeBatch } from '../domain/reservations.types.js';

const PURGE_BATCH_SIZE = 500;

/**
 * I-3 daily purge (BRIEF-101 P-7): every guest phone 30 days past its booking date goes, whoever entered it;
 * then every ticket buyer phone past its `phone_purge_at` (ticketing R5, BRIEF-141 P-5) — the name stays.
 * One transaction per batch of 500; logs the counts only, never a number.
 */
@Injectable()
export class PhonePurgeService {
  private readonly logger = new Logger(PhonePurgeService.name);

  public constructor(
    private readonly reservationRepository: IReservationRepository,
    private readonly ticketHoldRepository: ITicketHoldRepository,
  ) {}

  public async purgeDuePhones(): Promise<number> {
    const reservations = await this.purgeUntilDone('reservation', () => this.purgeReservationBatch());
    this.logger.log(`reservation.phones_purged count=${reservations}`);
    const holds = await this.purgeUntilDone('ticket_hold', () => this.purgeHoldBatch());
    this.logger.log(`ticket_hold.phones_purged count=${holds}`);
    return reservations + holds;
  }

  /** Until a batch finds nothing; a batch that clears fewer rows than it selected stops the run (no endless loop). */
  private async purgeUntilDone(table: string, purgeBatch: () => Promise<IPurgeBatch>): Promise<number> {
    let total = 0;
    for (;;) {
      const batch = await purgeBatch();
      total += batch.cleared;
      if (batch.selected === 0) return total;
      if (batch.cleared < batch.selected) return this.stopShort(table, batch, total);
    }
  }

  @Transactional()
  private async purgeReservationBatch(): Promise<IPurgeBatch> {
    const ids = await this.reservationRepository.findPhonesDueForPurge(PURGE_BATCH_SIZE);
    const cleared = await this.reservationRepository.clearPhones(ids);
    return { selected: ids.length, cleared };
  }

  @Transactional()
  private async purgeHoldBatch(): Promise<IPurgeBatch> {
    const ids = await this.ticketHoldRepository.findPhonesDueForPurge(PURGE_BATCH_SIZE);
    const cleared = await this.ticketHoldRepository.clearPhones(ids);
    return { selected: ids.length, cleared };
  }

  private stopShort(table: string, batch: IPurgeBatch, total: number): number {
    this.logger.warn(`${table}.phone_purge stopped: batch cleared ${batch.cleared} of ${batch.selected}`);
    return total;
  }
}
