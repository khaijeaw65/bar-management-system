import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

/** Gallery photo (R18). Soft delete; the S3 object stays (P-10). */
@Entity('venue_photo')
export class VenuePhotoEntity extends BaseEntity {
  @Column({ type: COL.VARCHAR, length: 500 })
  public photoKey!: string;

  @Column({ type: COL.SMALLINT })
  public sortOrder!: number;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public deletedAt!: Date | null;

  @Column({ type: COL.UUID, nullable: true })
  public deletedBy!: string | null;
}
