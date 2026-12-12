import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type {
  CreateImageUploadUrl,
  ImageUploadUrl,
  RemovedVenuePhoto,
  VenuePhoto,
  VenueProfile,
  VenueProfileWrite,
} from '@bar/contracts';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { blankToNull } from '../../../common/http/http-input.js';
import { StorageService, UPLOAD_URL_TTL_SECONDS } from '../../../common/storage/storage.service.js';
import type {
  IAttachedPhoto,
  IVenuePhoto,
  IVenueProfile,
  IVenueProfileFields,
  IVenueProfileView,
} from '../domain/events.types.js';
import { IVenueBookingSettings } from '../domain/ports/venue-booking-settings.port.js';
import { IVenueProfileRepository } from '../domain/ports/venue-profile.repository.port.js';
import { EventPhotoService } from './event-photo.service.js';

const GALLERY_LIMIT = 8;

/**
 * Venue profile + gallery (R18, R21, P-6, P-9, P-10). S3 work runs outside the transaction; the
 * profile row lock, the checks and the saves (incl. the venue booking settings) run inside it.
 */
@Injectable()
export class VenueProfileService {
  public constructor(
    private readonly profileRepository: IVenueProfileRepository,
    private readonly photoService: EventPhotoService,
    private readonly bookingSettings: IVenueBookingSettings,
    private readonly storage: StorageService,
    private readonly clock: Clock,
  ) {}

  public async get(): Promise<VenueProfile> {
    const profile = await this.requireProfile(await this.profileRepository.find());
    const gallery = await this.profileRepository.listPhotos();
    const settings = await this.bookingSettings.bookingSettings();
    return await this.present({ profile, gallery, settings });
  }

  public async put(input: VenueProfileWrite): Promise<VenueProfile> {
    const photo = await this.photoService.attachIfUpload('venue/cover', input.coverPhotoKey);
    const replaced = await this.withPhoto(photo, () => this.saveProfile(input, photo));
    await this.photoService.release(photo?.tmpKey, replaced);
    return await this.get();
  }

  /** A 5-minute presigned POST into `tmp/`; no DB write. */
  public async createImageUploadUrl(input: CreateImageUploadUrl): Promise<ImageUploadUrl> {
    const upload = await this.storage.presignUpload(input.contentType);
    const expiresAt = new Date(this.clock.now().getTime() + UPLOAD_URL_TTL_SECONDS * 1000).toISOString();
    return { url: upload.url, fields: upload.fields, key: upload.key, expiresAt };
  }

  public async addPhoto(key: string): Promise<VenuePhoto> {
    const photo = await this.photoService.attach('venue/gallery', key);
    const added = await this.withPhoto(photo, () => this.insertPhoto(photo));
    await this.photoService.release(photo.tmpKey);
    return await this.presentPhoto(added);
  }

  /** Saves the whole gallery order (DR-055); the URLs are signed after the commit, as on `get`. */
  public async reorderPhotos(ids: string[]): Promise<VenuePhoto[]> {
    await this.saveOrder(ids);
    return await this.presentPhotos(await this.profileRepository.listPhotos());
  }

  /** Takes the profile row lock first, as every gallery write does, so a remove cannot race a reorder (P-9). */
  @Transactional()
  public async removePhoto(photoId: string, actorId: string): Promise<RemovedVenuePhoto> {
    await this.requireProfile(await this.profileRepository.lock());
    const isRemoved = await this.profileRepository.removePhoto({ photoId, actorId, removedAt: this.clock.now() });
    this.verifyRemoved(isRemoved);
    return { id: photoId };
  }

  /** Returns the old cover's key when this save replaced or removed it, for deletion after commit. */
  @Transactional()
  private async saveProfile(input: VenueProfileWrite, photo: IAttachedPhoto | null): Promise<string | null> {
    const locked = await this.requireProfile(await this.profileRepository.lock());
    const fields = this.toFields(input, this.photoService.nextKey(input.coverPhotoKey, locked.coverPhotoKey, photo));
    await this.profileRepository.save(locked.id, fields);
    await this.bookingSettings.updateBookingSettings({
      depositPerHead: input.depositPerHead,
      bookingShowBeforeMin: input.bookingShowBeforeMin,
      bookingHorizonMonths: input.bookingHorizonMonths,
    });
    return locked.coverPhotoKey !== null && locked.coverPhotoKey !== fields.coverPhotoKey ? locked.coverPhotoKey : null;
  }

  /** Counted under the profile row lock, so two parallel adds cannot pass 8 (TX-1). */
  @Transactional()
  private async insertPhoto(photo: IAttachedPhoto): Promise<IVenuePhoto> {
    await this.requireProfile(await this.profileRepository.lock());
    const stats = await this.profileRepository.galleryStats();
    if (stats.activeCount >= GALLERY_LIMIT) {
      throw new DomainException('VENUE_PHOTO_LIMIT', 'ใส่รูปได้ไม่เกิน 8 รูป', 409);
    }
    return await this.profileRepository.insertPhoto(photo.key, stats.maxSortOrder + 1);
  }

  /** Under the profile row lock: `ids` must be exactly the active gallery, else nothing is written. */
  @Transactional()
  private async saveOrder(ids: string[]): Promise<void> {
    await this.requireProfile(await this.profileRepository.lock());
    const gallery = await this.profileRepository.listPhotos();
    this.verifySameGallery(ids, gallery);
    await this.profileRepository.saveOrder(ids);
  }

  private verifySameGallery(ids: string[], gallery: IVenuePhoto[]): void {
    const activeIds = new Set(gallery.map((photo) => photo.id));
    const isSameSet = ids.length === activeIds.size && new Set(ids).size === ids.length && ids.every((id) => activeIds.has(id));
    if (!isSameSet) throw new DomainException('VALIDATION_ERROR', 'รายการรูปไม่ตรงกับแกลเลอรีปัจจุบัน — โหลดใหม่', 400);
  }

  private async withPhoto<T>(photo: IAttachedPhoto | null, write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      await this.photoService.discard(photo);
      throw error;
    }
  }

  private verifyRemoved(isRemoved: boolean): void {
    if (!isRemoved) throw new DomainException('NOT_FOUND', 'ไม่พบรูป', 404);
  }

  private requireProfile(profile: IVenueProfile | null): IVenueProfile {
    if (!profile) throw new DomainException('NOT_FOUND', 'ไม่พบข้อมูลหน้าเว็บร้าน', 404);
    return profile;
  }

  private toFields(input: VenueProfileWrite, coverPhotoKey: string | null): IVenueProfileFields {
    return {
      name: input.name,
      tagline: blankToNull(input.tagline),
      aboutText: blankToNull(input.aboutText),
      coverPhotoKey,
      address: blankToNull(input.address),
      mapUrl: input.mapUrl,
      phone: input.phone,
      lineOaUrl: input.lineOaUrl,
      email: input.email,
      socials: input.socials,
      hours: input.hours,
      gettingHereNote: blankToNull(input.gettingHereNote),
      privacyNotice: blankToNull(input.privacyNotice),
    };
  }

  private async present(view: IVenueProfileView): Promise<VenueProfile> {
    const { profile, gallery, settings } = view;
    return {
      name: profile.name,
      tagline: profile.tagline,
      aboutText: profile.aboutText,
      coverPhotoKey: profile.coverPhotoKey,
      coverPhotoUrl: await this.photoService.urlFor(profile.coverPhotoKey),
      address: profile.address,
      mapUrl: profile.mapUrl,
      phone: profile.phone,
      lineOaUrl: profile.lineOaUrl,
      email: profile.email,
      socials: profile.socials,
      hours: profile.hours,
      gettingHereNote: profile.gettingHereNote,
      privacyNotice: profile.privacyNotice,
      photos: await this.presentPhotos(gallery),
      depositPerHead: settings.depositPerHead,
      bookingShowBeforeMin: settings.bookingShowBeforeMin,
      bookingHorizonMonths: settings.bookingHorizonMonths,
    };
  }

  private async presentPhotos(gallery: IVenuePhoto[]): Promise<VenuePhoto[]> {
    return await Promise.all(gallery.map((photo) => this.presentPhoto(photo)));
  }

  private async presentPhoto(photo: IVenuePhoto): Promise<VenuePhoto> {
    return { id: photo.id, url: await this.photoService.urlFor(photo.photoKey), sortOrder: photo.sortOrder };
  }
}
