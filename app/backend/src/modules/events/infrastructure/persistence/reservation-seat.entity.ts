import { Entity, PrimaryColumn } from 'typeorm';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** `reservation_seat` join table: no audit columns, so a plain entity (P-10). */
@Entity('reservation_seat')
export class ReservationSeatEntity {
  @PrimaryColumn({ type: COL.UUID })
  public reservationId!: string;

  @PrimaryColumn({ type: COL.UUID })
  public tableSeatId!: string;
}
