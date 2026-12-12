import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** One expense. `manual` rows come from the owner; `event` / `payroll` rows are written by their features (PS6). */
@Entity('expense')
export class ExpenseEntity extends BaseEntity {
  @Column({ type: COL.UUID })
  public categoryId!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2 })
  public amount!: string;

  @Column({ type: COL.DATE })
  public incurredOn!: string;

  @Column({ type: COL.TEXT, nullable: true })
  public note!: string | null;

  @Column({ type: COL.VARCHAR, length: 10, default: 'manual' })
  public source!: 'manual' | 'event' | 'payroll';

  @Column({ type: COL.UUID, nullable: true })
  public sourceId!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public deletedAt!: Date | null;

  @Column({ type: COL.UUID, nullable: true })
  public deletedBy!: string | null;
}
