import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { COL } from '../../../../common/constants/sql-column.constant.js';

@Entity('purchase_order_line')
export class PurchaseOrderLineEntity {
  @PrimaryGeneratedColumn(COL.UUID)
  public id!: string;

  @Column({ type: COL.UUID })
  public poId!: string;

  @Column({ type: COL.SMALLINT })
  public lineNo!: number;

  @Column({ type: COL.UUID })
  public inventoryItemId!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3 })
  public qtyPurchaseUnits!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2, nullable: true })
  public expectedUnitCost!: string | null;
}
