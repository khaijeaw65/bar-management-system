import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** `reservation` (schema §13). `consent_at` belongs to guest requests (E③) and is not mapped here. */
@Entity('reservation')
export class ReservationEntity extends BaseEntity {
  @Column({ type: COL.VARCHAR, length: 10 })
  public scope!: string;

  @Column({ type: COL.VARCHAR, length: 10 })
  public source!: string;

  @Column({ type: COL.TIMESTAMP })
  public startsAt!: Date;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public releaseAt!: Date | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public endsAt!: Date | null;

  @Column({ type: COL.VARCHAR, length: 100 })
  public guestName!: string;

  @Column({ type: COL.VARCHAR, length: 20, nullable: true })
  public guestPhone!: string | null;

  @Column({ type: COL.SMALLINT })
  public headcount!: number;

  @Column({ type: COL.TEXT, nullable: true })
  public note!: string | null;

  @Column({ type: COL.VARCHAR, length: 10, default: 'booked' })
  public status!: string;

  @Column({ type: COL.UUID, nullable: true })
  public visitId!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public phonePurgeAt!: Date | null;
}
