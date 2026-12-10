import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/**
 * Recipe line: many variants → one stock item. Owned by inventory — NEST-94 exception (BRIEF-085 P-14).
 * The table has no audit or timestamp columns, so no BaseEntity.
 */
@Entity('menu_variant_ingredient')
export class MenuVariantIngredientEntity {
  @PrimaryGeneratedColumn(COL.UUID)
  public id!: string;

  @Column({ type: COL.UUID })
  public menuItemVariantId!: string;

  @Column({ type: COL.UUID })
  public inventoryItemId!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 3 })
  public quantityUsed!: string;
}
