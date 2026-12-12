import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** A manager's tick on a hand-confirmed transfer. Un-tick = soft delete; a re-tick is a new row (DR-059). */
@Entity('shift_payment_check')
export class ShiftPaymentCheckEntity extends BaseEntity {
  @Column({ type: COL.UUID })
  public shiftId!: string;

  @Column({ type: COL.UUID })
  public paymentId!: string;

  @Column({ type: COL.UUID })
  public checkedBy!: string;

  @Column({ type: COL.TIMESTAMP })
  public checkedAt!: Date;

  @Column({ type: COL.TEXT, nullable: true })
  public note!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public deletedAt!: Date | null;

  @Column({ type: COL.UUID, nullable: true })
  public deletedBy!: string | null;
}
