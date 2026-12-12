import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** Counted once for every month it is active; never edited in place — end it and add a new one. */
@Entity('recurring_expense')
export class RecurringExpenseEntity extends BaseEntity {
  @Column({ type: COL.UUID })
  public categoryId!: string;

  @Column({ type: COL.VARCHAR, length: 200 })
  public name!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2 })
  public amount!: string;

  @Column({ type: COL.DATE })
  public activeFrom!: string;

  @Column({ type: COL.DATE, nullable: true })
  public activeUntil!: string | null;
}
