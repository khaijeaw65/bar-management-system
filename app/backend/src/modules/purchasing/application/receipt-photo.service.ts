import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  IMAGE_MAX_BYTES,
  ImageContentTypeSchema,
  type CreateImageUploadUrl,
  type ImageUploadUrl,
} from '@bar/contracts';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import {
  IMAGE_EXTENSION,
  StorageService,
  TMP_KEY_PATTERN,
  UPLOAD_URL_TTL_SECONDS,
} from '../../../common/storage/storage.service.js';
import type { StoredObject } from '../../../common/storage/storage.types.js';
import type { IAttachedReceiptPhoto } from '../domain/receipt.types.js';

/**
 * Receipt photo handling (BRIEF-098 P-13, DR-020): runs strictly outside any database transaction.
 */
@Injectable()
export class ReceiptPhotoService {
  private readonly logger = new Logger(ReceiptPhotoService.name);

  public constructor(
    private readonly storage: StorageService,
    private readonly clock: Clock,
  ) {}

  public async createUploadUrl(input: CreateImageUploadUrl): Promise<ImageUploadUrl> {
    const upload = await this.storage.presignUpload(input.contentType);
    const expiresAt = new Date(this.clock.now().getTime() + UPLOAD_URL_TTL_SECONDS * 1000).toISOString();
    return { url: upload.url, fields: upload.fields, key: upload.key, expiresAt };
  }

  public async attach(receiptId: string, tmpKey: string): Promise<IAttachedReceiptPhoto> {
    this.verifyTmpKeyPattern(tmpKey);
    const stored = await this.requireStoredObject(tmpKey);
    const extension = this.resolveExtension(stored.contentType, stored.size);
    const key = `receipts/${receiptId}/${randomUUID()}.${extension}`;
    await this.storage.copy(tmpKey, key);
    return { key, tmpKey };
  }

  /** DB write failed or replayed: drop the copied object; log orphan if delete fails (INT-4). */
  public async discard(photo: IAttachedReceiptPhoto | null): Promise<void> {
    if (!photo) return;
    await this.removeOrLogOrphan(photo.key);
  }

  /** After commit: remove the tmp/ upload slot quietly (1-day lifecycle is the backstop). */
  public async release(tmpKey: string | null | undefined): Promise<void> {
    if (!tmpKey) return;
    await this.removeTmpQuietly(tmpKey);
  }

  /** Presign a 1 h read URL outside any transaction; signing failure degrades to null + warn log (P-11 step 4). */
  public async signReadUrl(photoKey: string | null): Promise<string | null> {
    if (!photoKey) return null;
    try {
      return await this.storage.presignRead(photoKey);
    } catch (error) {
      this.logger.warn(`could not sign ${photoKey}: ${error instanceof Error ? error.name : 'error'}`);
      return null;
    }
  }

  private verifyTmpKeyPattern(tmpKey: string): void {
    if (!TMP_KEY_PATTERN.test(tmpKey)) {
      throw this.invalid('รูปไม่ถูกต้อง อัปโหลดรูปใหม่อีกครั้ง');
    }
  }

  private async requireStoredObject(tmpKey: string): Promise<StoredObject> {
    const stored = await this.storage.head(tmpKey);
    if (!stored) throw this.invalid('ไม่พบรูปที่อัปโหลด หรือหมดอายุแล้ว อัปโหลดรูปใหม่อีกครั้ง');
    return stored;
  }

  private resolveExtension(contentType: string | undefined, size: number): string {
    const parsedType = ImageContentTypeSchema.safeParse(contentType);
    if (!parsedType.success) throw this.invalid('รองรับเฉพาะรูป JPG, PNG หรือ WebP');
    if (size < 1 || size > IMAGE_MAX_BYTES) throw this.invalid('รูปต้องมีขนาดไม่เกิน 5 MB');
    return IMAGE_EXTENSION[parsedType.data];
  }

  private async removeOrLogOrphan(key: string): Promise<void> {
    try {
      await this.storage.remove(key);
    } catch {
      this.logger.warn(`receipt.photo.orphan ${JSON.stringify({ key })}`);
    }
  }

  private async removeTmpQuietly(key: string): Promise<void> {
    try {
      await this.storage.remove(key);
    } catch (error) {
      this.logger.warn(`could not delete ${key}: ${error instanceof Error ? error.name : 'error'}`);
    }
  }

  private invalid(message: string): DomainException {
    return new DomainException('VALIDATION_ERROR', message, 400);
  }
}
