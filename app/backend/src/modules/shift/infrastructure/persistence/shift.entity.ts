import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** One shift (design P1). Totals stay null until close, then never change (I-2). */
@Entity('shift')
export class ShiftEntity extends BaseEntity {
  @Column({ type: COL.DATE })
  public businessDate!: string;

  @Column({ type: COL.UUID })
  public openedBy!: string;

  @Column({ type: COL.TIMESTAMP })
  public openedAt!: Date;

  @Column({ type: COL.UUID, nullable: true })
  public closedBy!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public closedAt!: Date | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2, nullable: true })
  public totalTransferVerified!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2, nullable: true })
  public totalTransferManual!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2, nullable: true })
  public totalCash!: string | null;

  @Column({ type: COL.INT, nullable: true })
  public manualCount!: number | null;

  @Column({ type: COL.INT, nullable: true })
  public manualUnchecked!: number | null;

  /** Live visits at close (DR-065); null while open or for a shift closed before the column. */
  @Column({ type: COL.INT, nullable: true })
  public openTabCount!: number | null;

  @Column({ type: COL.UUID, nullable: true })
  public reviewedBy!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public reviewedAt!: Date | null;

  @Column({ type: COL.TEXT, nullable: true })
  public note!: string | null;
}
