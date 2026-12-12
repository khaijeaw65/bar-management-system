import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { COL } from '../../../../common/constants/sql-column.constant.js';

@Entity('stock_receipt_line')
export class StockReceiptLineEntity {
  @PrimaryGeneratedColumn(COL.UUID)
  public id!: string;

  @Column({ type: COL.UUID })
  public receiptId!: string;

  @Column({ type: COL.SMALLINT })
  public lineNo!: number;

  @Column({ type: COL.UUID, nullable: true })
  public inventoryItemId!: string | null;

  @Column({ type: COL.VARCHAR, length: 200 })
  public description!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public qtyPurchaseUnits!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public qtyBaseUnits!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2 })
  public lineTotal!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 4, nullable: true })
  public unitCostBase!: string | null;

  @Column({ type: COL.BOOLEAN, default: false })
  public isExpense!: boolean;

  @Column({ type: COL.BOOLEAN, default: false })
  public overOrdered!: boolean;
}
