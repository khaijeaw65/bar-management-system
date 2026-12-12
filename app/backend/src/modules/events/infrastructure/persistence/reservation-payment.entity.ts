import type {
  PaymentConfirmedVia,
  PaymentMethod,
  ReservationDepositStatus,
  ReservationPaymentKind,
} from '@bar/contracts';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** `reservation_payment` (schema §13, DR-039, DR-041): deposits and whole-bar fees. */
@Entity('reservation_payment')
export class ReservationPaymentEntity extends BaseEntity {
  @Column({ type: COL.UUID })
  public reservationId!: string;

  @Column({ type: COL.VARCHAR, length: 10 })
  public kind!: ReservationPaymentKind;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2 })
  public amount!: string;

  @Column({ type: COL.VARCHAR, length: 10 })
  public method!: PaymentMethod;

  @Column({ type: COL.VARCHAR, length: 10, default: 'pending' })
  public status!: ReservationDepositStatus;

  @Column({ type: COL.TEXT, nullable: true })
  public qrPayload!: string | null;

  @Column({ type: COL.VARCHAR, length: 100, nullable: true })
  public slipTransRef!: string | null;

  @Column({
    type: COL.ENUM,
    enum: ['webhook', 'manual', 'cash', 'slip_verify'],
    enumName: 'payment_confirmed_via',
    nullable: true,
  })
  public confirmedVia!: PaymentConfirmedVia | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public paidAt!: Date | null;

  @Column({ type: COL.UUID, nullable: true })
  public resolvedBy!: string | null;

  @Column({ type: COL.TEXT, nullable: true })
  public resolvedNote!: string | null;
}
