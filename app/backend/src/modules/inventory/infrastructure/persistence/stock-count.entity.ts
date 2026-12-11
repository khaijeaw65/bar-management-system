import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { COL } from '../../../../common/constants/sql-column.constant.js';
import type { StockCountStatus } from '../../domain/stock-count.types.js';

/**
 * BRIEF-096 P-7: stock_count has no created_by / updated_by, so it does not extend BaseEntity. updated_at is
 * mapped like base.entity.ts; trg_stock_count_updated_at sets it (DR-023). Status changes by save().
 */
@Entity('stock_count')
export class StockCountEntity {
  @PrimaryGeneratedColumn(COL.UUID)
  public id!: string;

  @Column({ type: COL.VARCHAR, length: 10, default: 'draft' })
  public status!: StockCountStatus;

  @Column({ type: COL.UUID })
  public countedBy!: string;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public submittedAt!: Date | null;

  @Column({ type: COL.UUID, nullable: true })
  public confirmedBy!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public confirmedAt!: Date | null;

  @CreateDateColumn({ type: COL.TIMESTAMP })
  public createdAt!: Date;

  @UpdateDateColumn({ type: COL.TIMESTAMP })
  public updatedAt!: Date;
}
