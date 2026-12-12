import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { VenueHoursSchema, VenueSocialsSchema } from '@bar/contracts';
import { In, IsNull, type Repository } from 'typeorm';
import type {
  IGalleryStats,
  IPhotoRemoval,
  IVenuePhoto,
  IVenueProfile,
  IVenueProfileFields,
} from '../../domain/events.types.js';
import { IVenueProfileRepository } from '../../domain/ports/venue-profile.repository.port.js';
import { VenuePhotoEntity } from './venue-photo.entity.js';
import { VenueProfileEntity } from './venue-profile.entity.js';

const GALLERY_READ_LIMIT = 50;

@Injectable()
export class VenueProfileTypeormRepository implements IVenueProfileRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async find(): Promise<IVenueProfile | null> {
    const rows = await this.profiles().find({ order: { createdAt: 'ASC' }, take: 1 });
    return rows[0] ? this.toProfile(rows[0]) : null;
  }

  public async lock(): Promise<IVenueProfile | null> {
    const rows = await this.profiles().find({
      order: { createdAt: 'ASC' },
      take: 1,
      lock: { mode: 'pessimistic_write' },
    });
    return rows[0] ? this.toProfile(rows[0]) : null;
  }

  public async save(id: string, fields: IVenueProfileFields): Promise<void> {
    const row = await this.profiles().findOneOrFail({ where: { id } });
    row.name = fields.name;
    row.tagline = fields.tagline;
    row.aboutText = fields.aboutText;
    row.coverPhotoKey = fields.coverPhotoKey;
    row.address = fields.address;
    row.mapUrl = fields.mapUrl;
    row.phone = fields.phone;
    row.lineOaUrl = fields.lineOaUrl;
    row.email = fields.email;
    row.socials = fields.socials;
    row.hours = fields.hours;
    row.gettingHereNote = fields.gettingHereNote;
    row.privacyNotice = fields.privacyNotice;
    await this.profiles().save(row);
  }

  public async listPhotos(): Promise<IVenuePhoto[]> {
    const rows = await this.photos().find({
      where: { deletedAt: IsNull() },
      order: { sortOrder: 'ASC', id: 'ASC' },
      take: GALLERY_READ_LIMIT,
    });
    return rows.map((row) => this.toPhoto(row));
  }

  public async galleryStats(): Promise<IGalleryStats> {
    const rows: Array<{ active_count: string; max_sort_order: number }> = await this.txHost.tx.query(
      `SELECT count(*) AS active_count, COALESCE(MAX(sort_order), 0) AS max_sort_order
         FROM venue_photo WHERE deleted_at IS NULL`,
    );
    return { activeCount: Number(rows[0]?.active_count), maxSortOrder: Number(rows[0]?.max_sort_order) };
  }

  public async insertPhoto(photoKey: string, sortOrder: number): Promise<IVenuePhoto> {
    const saved = await this.photos().save(this.photos().create({ photoKey, sortOrder }));
    return this.toPhoto(saved);
  }

  public async removePhoto(removal: IPhotoRemoval): Promise<boolean> {
    const row = await this.photos().findOne({
      where: { id: removal.photoId, deletedAt: IsNull() },
      lock: { mode: 'pessimistic_write' },
    });
    if (!row) return false;
    row.deletedAt = removal.removedAt;
    row.deletedBy = removal.actorId;
    await this.photos().save(row);
    return true;
  }

  public async saveOrder(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const rows = await this.photos().find({ where: { id: In(ids), deletedAt: IsNull() } });
    const rowsById = new Map(rows.map((row) => [row.id, row]));
    const ordered = ids.map((id, index) => this.withSortOrder(rowsById.get(id), index));
    await this.photos().save(ordered);
  }

  private profiles(): Repository<VenueProfileEntity> {
    return this.txHost.tx.getRepository(VenueProfileEntity);
  }

  private photos(): Repository<VenuePhotoEntity> {
    return this.txHost.tx.getRepository(VenuePhotoEntity);
  }

  private toProfile(row: VenueProfileEntity): IVenueProfile {
    return {
      id: row.id,
      name: row.name,
      tagline: row.tagline,
      aboutText: row.aboutText,
      coverPhotoKey: row.coverPhotoKey,
      address: row.address,
      mapUrl: row.mapUrl,
      phone: row.phone,
      lineOaUrl: row.lineOaUrl,
      email: row.email,
      // JSONB comes back untyped; the contract schema is the check that it still has the written shape.
      socials: VenueSocialsSchema.nullable().parse(row.socials),
      hours: VenueHoursSchema.nullable().parse(row.hours),
      gettingHereNote: row.gettingHereNote,
      privacyNotice: row.privacyNotice,
    };
  }

  // The service checked the set under the profile lock, so a missing row here is a broken caller, not user input.
  private withSortOrder(row: VenuePhotoEntity | undefined, sortOrder: number): VenuePhotoEntity {
    if (!row) throw new Error('saveOrder: an id is not an active venue photo');
    row.sortOrder = sortOrder;
    return row;
  }

  private toPhoto(row: VenuePhotoEntity): IVenuePhoto {
    return { id: row.id, photoKey: row.photoKey, sortOrder: row.sortOrder };
  }
}
