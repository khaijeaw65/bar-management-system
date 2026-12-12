import type { VenueHours, VenueSocials } from '@bar/contracts';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';

@Entity('venue_profile')
export class VenueProfileEntity extends BaseEntity {
  @Column({ type: COL.VARCHAR, length: 200 })
  public name!: string;

  @Column({ type: COL.VARCHAR, length: 200, nullable: true })
  public tagline!: string | null;

  @Column({ type: COL.TEXT, nullable: true })
  public aboutText!: string | null;

  @Column({ type: COL.VARCHAR, length: 500, nullable: true })
  public coverPhotoKey!: string | null;

  @Column({ type: COL.TEXT, nullable: true })
  public address!: string | null;

  @Column({ type: COL.VARCHAR, length: 500, nullable: true })
  public mapUrl!: string | null;

  @Column({ type: COL.VARCHAR, length: 20, nullable: true })
  public phone!: string | null;

  @Column({ type: COL.VARCHAR, length: 500, nullable: true })
  public lineOaUrl!: string | null;

  @Column({ type: COL.VARCHAR, length: 200, nullable: true })
  public email!: string | null;

  @Column({ type: COL.JSONB, nullable: true })
  public socials!: VenueSocials | null;

  @Column({ type: COL.JSONB, nullable: true })
  public hours!: VenueHours | null;

  @Column({ type: COL.TEXT, nullable: true })
  public gettingHereNote!: string | null;

  @Column({ type: COL.TEXT, nullable: true })
  public privacyNotice!: string | null;
}
