import { Column, Entity, PrimaryColumn } from 'typeorm';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** BRIEF-096 P-7: plain line table, composite key; system_qty is frozen at submit. */
@Entity('stock_count_line')
export class StockCountLineEntity {
  @PrimaryColumn({ type: COL.UUID })
  public countId!: string;

  @PrimaryColumn({ type: COL.UUID })
  public inventoryItemId!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public countedQty!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public systemQty!: string | null;
}
