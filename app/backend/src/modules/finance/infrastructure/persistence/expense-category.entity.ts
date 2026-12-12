import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** Deleting a category keeps the row (soft delete, R5): its expenses still show its name. */
@Entity('expense_category')
export class ExpenseCategoryEntity extends BaseEntity {
  @Column({ type: COL.VARCHAR, length: 100 })
  public name!: string;

  @Column({ type: COL.SMALLINT, default: 0 })
  public sortOrder!: number;

  @Column({ type: COL.BOOLEAN, default: true })
  public isActive!: boolean;

  @Column({ type: COL.BOOLEAN, default: false })
  public isSystem!: boolean;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public deletedAt!: Date | null;

  @Column({ type: COL.UUID, nullable: true })
  public deletedBy!: string | null;
}
