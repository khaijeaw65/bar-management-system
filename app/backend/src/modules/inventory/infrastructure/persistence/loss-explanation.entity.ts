import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** Plain entity: loss_explanation has no updated_at; created_by is set by the service (BRIEF-094 P-12). */
@Entity('loss_explanation')
export class LossExplanationEntity {
  @PrimaryGeneratedColumn(COL.UUID)
  public id!: string;

  @Column({ type: COL.UUID })
  public containerOpenId!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3 })
  public qty!: string;

  @Column({ type: COL.VARCHAR, length: 50 })
  public reason!: string;

  @Column({ type: COL.TEXT, nullable: true })
  public note!: string | null;

  @Column({ type: COL.UUID })
  public createdBy!: string;

  @CreateDateColumn({ type: COL.TIMESTAMP })
  public createdAt!: Date;
}
