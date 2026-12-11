import type { ReceiptPaymentMethod, ReceiptSource } from '@bar/contracts';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

@Entity('stock_receipt')
export class StockReceiptEntity extends BaseEntity {
  @Column({ type: COL.UUID, unique: true })
  public clientKey!: string;

  @Column({ type: COL.VARCHAR, length: 10 })
  public source!: ReceiptSource;

  @Column({ type: COL.UUID, nullable: true })
  public poId!: string | null;

  @Column({ type: COL.UUID, nullable: true })
  public supplierId!: string | null;

  @Column({ type: COL.TIMESTAMP })
  public receivedAt!: Date;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2 })
  public total!: string;

  @Column({ type: COL.VARCHAR, length: 10 })
  public paymentMethod!: ReceiptPaymentMethod;

  @Column({ type: COL.BOOLEAN, default: false })
  public paid!: boolean;

  @Column({ type: COL.DATE, nullable: true })
  public dueDate!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public paidAt!: Date | null;

  @Column({ type: COL.VARCHAR, length: 500, nullable: true })
  public photoKey!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public cancelledAt!: Date | null;

  @Column({ type: COL.UUID, nullable: true })
  public cancelledBy!: string | null;
}
