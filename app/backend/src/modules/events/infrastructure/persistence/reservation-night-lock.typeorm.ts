import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { addDays, businessDate } from '../../../../common/business-date.js';
import type { IEventWindow } from '../../domain/events.types.js';
import { IReservationNightLock } from '../../domain/ports/reservation-night-lock.port.js';
import { LOCK_RESERVATION_NIGHTS } from './reservation.sql.js';

// A business-day cut-off of midnight turns an instant into its Bangkok calendar date.
const CALENDAR_DAY = '00:00:00';

/** Never `businessDateLockKey`: that key space belongs to order numbering (P-6). */
@Injectable()
export class ReservationNightLockTypeorm implements IReservationNightLock {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async acquire(window: IEventWindow): Promise<void> {
    await this.txHost.tx.query(LOCK_RESERVATION_NIGHTS, [this.nightsOf(window)]);
  }

  /** Every Bangkok date from the start's to the end's, ascending. */
  private nightsOf(window: IEventWindow): string[] {
    const nights: string[] = [];
    const last = businessDate(window.endsAt, CALENDAR_DAY);
    for (let night = businessDate(window.startsAt, CALENDAR_DAY); night <= last; night = addDays(night, 1)) {
      nights.push(night);
    }
    return nights;
  }
}
