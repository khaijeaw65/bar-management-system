import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** Plain entity: stock_override has no audit or updated_at columns (BRIEF-090 P-13). */
@Entity('stock_override')
export class StockOverrideEntity {
  @PrimaryGeneratedColumn(COL.UUID)
  public id!: string;

  @Column({ type: COL.UUID })
  public inventoryItemId!: string;

  @Column({ type: COL.UUID })
  public menuItemId!: string;

  @Column({ type: COL.UUID })
  public staffId!: string;

  @CreateDateColumn({ type: COL.TIMESTAMP })
  public createdAt!: Date;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3 })
  public systemQty!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public claimedQty!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public clearedAt!: Date | null;

  @Column({ type: COL.VARCHAR, length: 10, default: 'open' })
  public status!: 'open' | 'met' | 'unmet';

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public unmetQty!: string | null;

  @Column({ type: COL.VARCHAR, length: 20, nullable: true })
  public resolvedByType!: 'container_open' | 'count' | null;

  @Column({ type: COL.UUID, nullable: true })
  public resolvedById!: string | null;

  @Column({ type: COL.UUID, nullable: true })
  public checkedBy!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public checkedAt!: Date | null;

  @Column({ type: COL.TEXT, nullable: true })
  public checkNote!: string | null;
}
