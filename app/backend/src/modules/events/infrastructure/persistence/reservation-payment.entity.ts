import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/**
 * `reservation_payment` (schema §13, DR-039). E④ writes only the `pending` row at confirm; the QR, slip and
 * resolve columns (E⑥) are left to the database defaults.
 */
@Entity('reservation_payment')
export class ReservationPaymentEntity extends BaseEntity {
  @Column({ type: COL.UUID })
  public reservationId!: string;

  @Column({ type: COL.VARCHAR, length: 10 })
  public kind!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2 })
  public amount!: string;

  @Column({ type: COL.VARCHAR, length: 10 })
  public method!: string;

  @Column({ type: COL.VARCHAR, length: 10, default: 'pending' })
  public status!: string;
}
