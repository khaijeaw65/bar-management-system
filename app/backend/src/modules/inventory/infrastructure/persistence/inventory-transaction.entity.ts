import { InvTxTypeSchema, type InvTxType } from '@bar/contracts';
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** Append-only stock ledger: never updated or deleted, so no BaseEntity (BRIEF-085 P-11). */
@Entity('inventory_transaction')
export class InventoryTransactionEntity {
  @PrimaryGeneratedColumn(COL.UUID)
  public id!: string;

  @Column({ type: COL.UUID })
  public inventoryItemId!: string;

  @Column({ type: COL.ENUM, enum: [...InvTxTypeSchema.options], enumName: 'inv_tx_type' })
  public txType!: InvTxType;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3 })
  public deltaQuantity!: string;

  @Column({ type: COL.VARCHAR, length: 50, nullable: true })
  public reason!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 4, nullable: true })
  public unitCostSnapshot!: string | null;

  @Column({ type: COL.VARCHAR, length: 100, nullable: true })
  public referenceType!: string | null;

  @Column({ type: COL.UUID, nullable: true })
  public referenceId!: string | null;

  @Column({ type: COL.TEXT, nullable: true })
  public notes!: string | null;

  @Column({ type: COL.UUID, nullable: true })
  public createdBy!: string | null;

  @CreateDateColumn({ type: COL.TIMESTAMP })
  public createdAt!: Date;
}
