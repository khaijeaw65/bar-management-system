import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

@Entity('event_category')
export class EventCategoryEntity extends BaseEntity {
  @Column({ type: COL.VARCHAR, length: 50 })
  public name!: string;

  @Column({ type: COL.SMALLINT, default: 0 })
  public sortOrder!: number;

  @Column({ type: COL.BOOLEAN, default: true })
  public isActive!: boolean;
}
