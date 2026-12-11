import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { IMAGE_MAX_BYTES, ImageContentTypeSchema } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { IMAGE_EXTENSION, StorageService, TMP_KEY_PATTERN } from '../../../common/storage/storage.service.js';
import type { IAttachedPhoto, PhotoFolder } from '../domain/events.types.js';

/**
 * Photo handling around an events write (DR-020, mirror of MenuPhotoService): check what the browser
 * uploaded, copy it to its own folder before the DB write, and clean up after — never inside a DB transaction.
 */
@Injectable()
export class EventPhotoService {
  private readonly logger = new Logger(EventPhotoService.name);

  public constructor(private readonly storage: StorageService) {}

  /** Whether `key` names an upload slot (as opposed to a photo already in its own folder). */
  public isTmpKey(key: string): boolean {
    return key.startsWith('tmp/');
  }

  /** Re-checks the uploaded object (S3 enforced the policy; the server verifies) and copies it. */
  public async attach(folder: PhotoFolder, tmpKey: string): Promise<IAttachedPhoto> {
    if (!TMP_KEY_PATTERN.test(tmpKey)) throw this.invalid('รูปไม่ถูกต้อง อัปโหลดรูปใหม่อีกครั้ง');
    const stored = await this.storage.head(tmpKey);
    if (!stored) throw this.invalid('ไม่พบรูปที่อัปโหลด หรือหมดอายุแล้ว อัปโหลดรูปใหม่อีกครั้ง');
    const type = ImageContentTypeSchema.safeParse(stored.contentType);
    if (!type.success) throw this.invalid('รองรับเฉพาะรูป JPG, PNG หรือ WebP');
    if (stored.size < 1 || stored.size > IMAGE_MAX_BYTES) throw this.invalid('รูปต้องมีขนาดไม่เกิน 5 MB');
    const key = `${folder}/${randomUUID()}.${IMAGE_EXTENSION[type.data]}`;
    await this.storage.copy(tmpKey, key);
    return { key, tmpKey };
  }

  /** A `tmp/` key is checked and copied; null needs no S3 call; any other key is judged by the caller. */
  public async attachIfUpload(folder: PhotoFolder, key: string | null): Promise<IAttachedPhoto | null> {
    return key && this.isTmpKey(key) ? await this.attach(folder, key) : null;
  }

  /** The DB write failed: drop the copy so no object is left behind. */
  public async discard(photo: IAttachedPhoto | null): Promise<void> {
    if (photo) await this.removeQuietly(photo.key);
  }

  /** After commit: the upload slot and the photo this write replaced or removed. */
  public async release(...keys: Array<string | null | undefined>): Promise<void> {
    for (const key of keys.filter((candidate): candidate is string => Boolean(candidate))) {
      await this.removeQuietly(key);
    }
  }

  /** A photo is decoration: a signing failure shows "no photo" and never fails a read. */
  public async urlFor(key: string | null): Promise<string | null> {
    if (!key) return null;
    try {
      return await this.storage.presignRead(key);
    } catch (error) {
      this.logger.warn(`could not sign ${key}: ${error instanceof Error ? error.name : 'error'}`);
      return null;
    }
  }

  /** P-5 / P-6: null → remove · attached `tmp/` → replace · the stored key → keep · else 400. */
  public nextKey(requested: string | null, stored: string | null, photo: IAttachedPhoto | null): string | null {
    if (requested === null) return null;
    if (photo) return photo.key;
    if (requested === stored) return stored;
    throw this.foreignImageKey();
  }

  public foreignImageKey(): DomainException {
    return this.invalid('รูปไม่ถูกต้อง อัปโหลดรูปใหม่อีกครั้ง');
  }

  private async removeQuietly(key: string): Promise<void> {
    try {
      await this.storage.remove(key);
    } catch (error) {
      // The bucket's 1-day tmp/ lifecycle is the backstop for tmp keys; a stray photo object is harmless.
      this.logger.warn(`could not delete ${key}: ${error instanceof Error ? error.name : 'error'}`);
    }
  }

  private invalid(message: string): DomainException {
    return new DomainException('VALIDATION_ERROR', message, 400);
  }
}
