import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/**
 * `event` (schema §13). Ticket-sale columns (ticket_price, capacity, early bird, max_per_*) are not mapped:
 * ticketing T① owns them and the database defaults apply. `reservation_id` is set for `private` rows only (E④).
 */
@Entity('event')
export class EventEntity extends BaseEntity {
  @Column({ type: COL.VARCHAR, length: 10 })
  public kind!: string;

  @Column({ type: COL.UUID, nullable: true })
  public categoryId!: string | null;

  @Column({ type: COL.VARCHAR, length: 200 })
  public title!: string;

  @Column({ type: COL.VARCHAR, length: 500, nullable: true })
  public posterKey!: string | null;

  @Column({ type: COL.TEXT, nullable: true })
  public description!: string | null;

  @Column({ type: COL.TIMESTAMP })
  public startsAt!: Date;

  @Column({ type: COL.TIMESTAMP })
  public endsAt!: Date;

  @Column({ type: COL.VARCHAR, length: 200, nullable: true })
  public performer!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2, nullable: true })
  public performerFee!: string | null;

  @Column({ type: COL.VARCHAR, length: 10, default: 'draft' })
  public status!: string;

  @Column({ type: COL.UUID, nullable: true })
  public reservationId!: string | null;
}
