import type { PurchaseOrderStatus } from '@bar/contracts';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

@Entity('purchase_order')
export class PurchaseOrderEntity extends BaseEntity {
  @Column({ type: COL.VARCHAR, length: 20, unique: true })
  public poNo!: string;

  @Column({ type: COL.UUID })
  public supplierId!: string;

  @Column({ type: COL.VARCHAR, length: 15, default: 'draft' })
  public status!: PurchaseOrderStatus;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public sentAt!: Date | null;

  @Column({ type: COL.TEXT, nullable: true })
  public note!: string | null;
}
