import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VenueProfileWrite } from '@bar/contracts';
import { asStorage, FakeStorage } from '../../../../test/fake-storage.js';
import type {
  IBookingSettings,
  IGalleryStats,
  IPhotoRemoval,
  IVenuePhoto,
  IVenueProfile,
  IVenueProfileFields,
} from '../domain/events.types.js';
import { IVenueBookingSettings } from '../domain/ports/venue-booking-settings.port.js';
import { IVenueProfileRepository } from '../domain/ports/venue-profile.repository.port.js';
import { EventPhotoService } from './event-photo.service.js';
import { VenueProfileService } from './venue-profile.service.js';

// The real module stays for the venue module's imports; only the decorator becomes a pass-through.
vi.mock('@nestjs-cls/transactional', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@nestjs-cls/transactional')>()),
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const NOW = new Date('2026-12-11T10:00:00.000Z');
const tmpKey = (n: number): string => `tmp/0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b${String(n).padStart(2, '0')}.jpg`;

class MemoryProfileRepository extends IVenueProfileRepository {
  public profile: IVenueProfile = {
    id: 'profile-1',
    name: 'ร้านทดสอบ',
    tagline: null,
    aboutText: null,
    coverPhotoKey: null,
    address: null,
    mapUrl: null,
    phone: null,
    lineOaUrl: null,
    email: null,
    socials: null,
    hours: null,
    gettingHereNote: null,
    privacyNotice: null,
  };
  public photos: Array<IVenuePhoto & { deletedAt: Date | null; deletedBy: string | null }> = [];

  public async find(): Promise<IVenueProfile | null> {
    return this.profile;
  }

  public async lock(): Promise<IVenueProfile | null> {
    return this.profile;
  }

  public async save(id: string, fields: IVenueProfileFields): Promise<void> {
    this.profile = { id, ...fields };
  }

  public async listPhotos(): Promise<IVenuePhoto[]> {
    return this.photos.filter((photo) => photo.deletedAt === null);
  }

  public async galleryStats(): Promise<IGalleryStats> {
    const active = await this.listPhotos();
    return { activeCount: active.length, maxSortOrder: Math.max(0, ...active.map((photo) => photo.sortOrder)) };
  }

  public async insertPhoto(photoKey: string, sortOrder: number): Promise<IVenuePhoto> {
    const photo = { id: `photo-${this.photos.length + 1}`, photoKey, sortOrder, deletedAt: null, deletedBy: null };
    this.photos.push(photo);
    return { id: photo.id, photoKey, sortOrder };
  }

  public async removePhoto(removal: IPhotoRemoval): Promise<boolean> {
    const photo = this.photos.find((row) => row.id === removal.photoId && row.deletedAt === null);
    if (!photo) return false;
    photo.deletedAt = removal.removedAt;
    photo.deletedBy = removal.actorId;
    return true;
  }
}

class MemoryBookingSettings extends IVenueBookingSettings {
  public saved: IBookingSettings[] = [];

  public async bookingSettings(): Promise<IBookingSettings> {
    return this.saved.at(-1) ?? { depositPerHead: null, bookingShowBeforeMin: 60, bookingHorizonMonths: 6 };
  }

  public async updateBookingSettings(settings: IBookingSettings): Promise<void> {
    this.saved.push(settings);
  }

  public async businessDayCutoff(): Promise<string> {
    return '06:00';
  }
}

function form(coverPhotoKey: string | null): VenueProfileWrite {
  return {
    name: 'Bar',
    tagline: null,
    aboutText: null,
    coverPhotoKey,
    address: null,
    mapUrl: null,
    phone: null,
    lineOaUrl: null,
    email: null,
    socials: null,
    hours: null,
    gettingHereNote: null,
    privacyNotice: null,
    depositPerHead: '100.00',
    bookingShowBeforeMin: 90,
    bookingHorizonMonths: 4,
  };
}

describe('VenueProfileService', () => {
  let repository: MemoryProfileRepository;
  let storage: FakeStorage;
  let settings: MemoryBookingSettings;
  let service: VenueProfileService;

  beforeEach(() => {
    repository = new MemoryProfileRepository();
    storage = new FakeStorage();
    settings = new MemoryBookingSettings();
    service = new VenueProfileService(
      repository,
      new EventPhotoService(asStorage(storage)),
      settings,
      asStorage(storage),
      { now: () => NOW },
    );
  });

  it('saves the form, copies the cover into venue/cover/ and hands the booking settings to the venue module', async () => {
    storage.upload(tmpKey(1), 1024, 'image/jpeg');
    const saved = await service.put(form(tmpKey(1)));
    expect(saved.coverPhotoKey).toMatch(/^venue\/cover\//);
    expect(storage.keys('tmp/')).toEqual([]);
    expect(settings.saved).toEqual([{ depositPerHead: '100.00', bookingShowBeforeMin: 90, bookingHorizonMonths: 4 }]);
    expect(saved.bookingHorizonMonths).toBe(4);
  });

  it('refuses a cover key that is neither an upload nor the stored one, and writes nothing', async () => {
    await expect(service.put(form('venue/cover/other.jpg'))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(repository.profile.name).toBe('ร้านทดสอบ');
    expect(settings.saved).toEqual([]);
  });

  it('deletes the replaced cover after the save', async () => {
    storage.upload(tmpKey(1), 1024, 'image/jpeg');
    const first = await service.put(form(tmpKey(1)));
    storage.upload(tmpKey(2), 1024, 'image/jpeg');
    const second = await service.put(form(tmpKey(2)));
    expect(storage.keys('venue/cover/')).toEqual([second.coverPhotoKey]);
    expect(second.coverPhotoKey).not.toBe(first.coverPhotoKey);
  });

  it('adds up to 8 gallery photos, refuses a 9th and drops its copy', async () => {
    for (let n = 1; n <= 9; n += 1) storage.upload(tmpKey(n), 1024, 'image/jpeg');
    for (let n = 1; n <= 8; n += 1) expect((await service.addPhoto(tmpKey(n))).sortOrder).toBe(n);
    await expect(service.addPhoto(tmpKey(9))).rejects.toMatchObject({ code: 'VENUE_PHOTO_LIMIT', status: 409 });
    expect(storage.keys('venue/gallery/')).toHaveLength(8);
  });

  it('soft-deletes a photo with who and when, then answers 404 for it', async () => {
    storage.upload(tmpKey(1), 1024, 'image/jpeg');
    const added = await service.addPhoto(tmpKey(1));
    expect(await service.removePhoto(added.id, 'staff-1')).toEqual({ id: added.id });
    expect(repository.photos[0]).toMatchObject({ deletedAt: NOW, deletedBy: 'staff-1' });
    await expect(service.removePhoto(added.id, 'staff-1')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
