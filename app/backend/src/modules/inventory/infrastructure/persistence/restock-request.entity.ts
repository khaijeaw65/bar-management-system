import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

@Entity('restock_request')
export class RestockRequestEntity extends BaseEntity {
  @Column({ type: COL.UUID })
  public inventoryItemId!: string;

  @Column({ type: COL.TEXT, nullable: true })
  public notes!: string | null;

  @Column({ type: COL.VARCHAR, length: 50, default: 'pending' })
  public status!: string;
}
