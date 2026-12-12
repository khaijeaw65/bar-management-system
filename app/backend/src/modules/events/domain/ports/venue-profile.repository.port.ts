import type { IGalleryStats, IPhotoRemoval, IVenuePhoto, IVenueProfile, IVenueProfileFields } from '../events.types.js';

export abstract class IVenueProfileRepository {
  /** The single row the events migration seeded; null only on a database that skipped it. */
  public abstract find(): Promise<IVenueProfile | null>;
  /** The same row, `SELECT … FOR UPDATE` (P-17). */
  public abstract lock(): Promise<IVenueProfile | null>;
  public abstract save(id: string, fields: IVenueProfileFields): Promise<void>;
  /** Active gallery photos by sort order. */
  public abstract listPhotos(): Promise<IVenuePhoto[]>;
  public abstract galleryStats(): Promise<IGalleryStats>;
  public abstract insertPhoto(photoKey: string, sortOrder: number): Promise<IVenuePhoto>;
  /** Soft delete (NEST-50); false when no active photo has that id. */
  public abstract removePhoto(removal: IPhotoRemoval): Promise<boolean>;
  /** `sort_order` = index for each of these active photo ids (DR-055); call under the profile lock. */
  public abstract saveOrder(ids: string[]): Promise<void>;
}
