import { InvCategorySchema, type InvCategory, type InventoryUnit } from '@bar/contracts';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** default_supplier_id is written by purchasing through StockItemSupplierService (BRIEF-113 P-6). */
@Entity('inventory_item')
export class InventoryItemEntity extends BaseEntity {
  @Column({ type: COL.VARCHAR, length: 200 })
  public name!: string;

  @Column({ type: COL.ENUM, enum: [...InvCategorySchema.options], enumName: 'inv_category' })
  public category!: InvCategory;

  @Column({ type: COL.VARCHAR, length: 10 })
  public unit!: InventoryUnit;

  @Column({ type: COL.VARCHAR, length: 50, nullable: true })
  public containerName!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public containerSize!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3 })
  public quantityOnHand!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public lowStockThreshold!: string | null;

  @Column({ type: COL.BOOLEAN, name: 'auto_86_enabled' })
  public auto86Enabled!: boolean;

  @Column({ type: COL.UUID, nullable: true })
  public defaultSupplierId!: string | null;

  @Column({ type: COL.VARCHAR, length: 50, nullable: true })
  public purchaseUnit!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3, nullable: true })
  public unitsPerPurchase!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 4, nullable: true })
  public averageCost!: string | null;

  @Column({ type: COL.BOOLEAN, default: true })
  public isActive!: boolean;
}
