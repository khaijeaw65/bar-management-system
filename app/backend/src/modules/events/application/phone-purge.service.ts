import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import type { IPurgeBatch } from '../domain/reservations.types.js';

const PURGE_BATCH_SIZE = 500;

/**
 * I-3 daily purge (BRIEF-101 P-7): every guest phone 30 days past its booking date goes, whoever entered it.
 * One transaction per batch of 500; logs the count only, never a number.
 */
@Injectable()
export class PhonePurgeService {
  private readonly logger = new Logger(PhonePurgeService.name);

  public constructor(private readonly reservationRepository: IReservationRepository) {}

  public async purgeDuePhones(): Promise<number> {
    const total = await this.purgeUntilDone();
    this.logger.log(`reservation.phones_purged count=${total}`);
    return total;
  }

  /** Until a batch finds nothing; a batch that clears fewer rows than it selected stops the run (no endless loop). */
  private async purgeUntilDone(): Promise<number> {
    let total = 0;
    for (;;) {
      const batch = await this.purgeBatch();
      total += batch.cleared;
      if (batch.selected === 0) return total;
      if (batch.cleared < batch.selected) return this.stopShort(batch, total);
    }
  }

  @Transactional()
  private async purgeBatch(): Promise<IPurgeBatch> {
    const ids = await this.reservationRepository.findPhonesDueForPurge(PURGE_BATCH_SIZE);
    const cleared = await this.reservationRepository.clearPhones(ids);
    return { selected: ids.length, cleared };
  }

  private stopShort(batch: IPurgeBatch, total: number): number {
    this.logger.warn(`reservation.phone_purge stopped: batch cleared ${batch.cleared} of ${batch.selected}`);
    return total;
  }
}
