import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

@Entity('supplier')
export class SupplierEntity extends BaseEntity {
  @Column({ type: COL.VARCHAR, length: 200 })
  public name!: string;

  @Column({ type: COL.VARCHAR, length: 200, nullable: true })
  public contactName!: string | null;

  @Column({ type: COL.VARCHAR, length: 20, nullable: true })
  public phone!: string | null;

  @Column({ type: COL.VARCHAR, length: 100, nullable: true })
  public lineId!: string | null;

  @Column({ type: COL.INT, default: 0 })
  public creditDays!: number;

  @Column({ type: COL.TEXT, nullable: true })
  public note!: string | null;

  @Column({ type: COL.BOOLEAN, default: true })
  public isActive!: boolean;
}
