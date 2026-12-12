import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** Plain entity: container_open has no audit or updated_at columns (BRIEF-094 P-12). */
@Entity('container_open')
export class ContainerOpenEntity {
  @PrimaryGeneratedColumn(COL.UUID)
  public id!: string;

  @Column({ type: COL.UUID })
  public inventoryItemId!: string;

  @Column({ type: COL.UUID })
  public openedBy!: string;

  // P-2: written as statement_timestamp() of the INSERT, never the column default.
  @Column({ type: COL.TIMESTAMP })
  public openedAt!: Date;

  @Column({ type: COL.UUID })
  public clientKey!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3 })
  public containerSizeSnapshot!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public usedSincePrevious!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public missing!: string | null;

  @Column({ type: COL.DECIMAL, precision: 6, scale: 2, nullable: true })
  public missingPct!: string | null;

  @Column({ type: COL.BOOLEAN, default: false })
  public overThreshold!: boolean;

  @Column({ type: COL.BOOLEAN, default: false })
  public soldBeyond!: boolean;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public undoneAt!: Date | null;
}
