import { Logger } from '@nestjs/common';
import { vi } from 'vitest';
import { DomainException } from '../../../common/domain-exception.js';
import { FakeStorage, asStorage } from '../../../../test/fake-storage.js';
import { ReceiptPhotoService } from './receipt-photo.service.js';

const NOW = new Date('2026-12-11T14:00:00.000Z');
const RECEIPT_ID = '11111111-1111-4111-8111-111111111111';
const MB = 1024 * 1024;

describe('ReceiptPhotoService (BRIEF-098 P-13)', () => {
  let storage: FakeStorage;
  let service: ReceiptPhotoService;

  beforeEach(() => {
    storage = new FakeStorage();
    service = new ReceiptPhotoService(asStorage(storage), { now: () => NOW });
  });

  it('presigns upload URL with expiresAt = clock.now + 300s', async () => {
    const slot = await service.createUploadUrl({ contentType: 'image/jpeg' });
    expect(slot.key).toMatch(/^tmp\/[0-9a-f-]{36}\.jpg$/);
    expect(slot.expiresAt).toBe('2026-12-11T14:05:00.000Z');
  });

  it('attaches a valid uploaded tmp photo to receipts/<receiptId>/ and removes tmp on release', async () => {
    const slot = await service.createUploadUrl({ contentType: 'image/png' });
    storage.upload(slot.key, 2048, 'image/png');

    const attached = await service.attach(RECEIPT_ID, slot.key);
    expect(attached.key).toMatch(new RegExp(`^receipts/${RECEIPT_ID}/[0-9a-f-]{36}\\.png$`));
    expect(attached.tmpKey).toBe(slot.key);
    expect(storage.objects.has(attached.key)).toBe(true);

    await service.release(attached.tmpKey);
    expect(storage.objects.has(slot.key)).toBe(false);
    expect(storage.objects.has(attached.key)).toBe(true);
  });

  it('rejects foreign key, missing object, non-image type, and >5 MB upload with 400 VALIDATION_ERROR', async () => {
    const missing = await service.createUploadUrl({ contentType: 'image/jpeg' });
    const badType = await service.createUploadUrl({ contentType: 'image/jpeg' });
    storage.upload(badType.key, 500, 'text/plain');
    const oversized = await service.createUploadUrl({ contentType: 'image/jpeg' });
    storage.upload(oversized.key, 5 * MB + 1, 'image/jpeg');

    for (const key of ['tmp/not-ours.jpg', missing.key, badType.key, oversized.key]) {
      const error = await service.attach(RECEIPT_ID, key).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(DomainException);
      expect((error as DomainException).code).toBe('VALIDATION_ERROR');
      expect((error as DomainException).getStatus()).toBe(400);
    }
    expect(storage.keys('receipts/')).toEqual([]);
  });

  it('discards copied photo on failure and logs receipt.photo.orphan when remove fails (INT-4)', async () => {
    const slot = await service.createUploadUrl({ contentType: 'image/jpeg' });
    storage.upload(slot.key, 500, 'image/jpeg');
    const attached = await service.attach(RECEIPT_ID, slot.key);

    storage.failRemove = true;
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await service.discard(attached);
    expect(warnSpy).toHaveBeenCalledWith(`receipt.photo.orphan ${JSON.stringify({ key: attached.key })}`);
    warnSpy.mockRestore();

    storage.failRemove = false;
    await service.discard(attached);
    expect(storage.objects.has(attached.key)).toBe(false);
  });

  it('signReadUrl returns null and warns instead of throwing when signing fails', async () => {
    expect(await service.signReadUrl(null)).toBeNull();
    storage.failRead = true;
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    expect(await service.signReadUrl(`receipts/${RECEIPT_ID}/a.jpg`)).toBeNull();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('throws DomainException on invalid tmpKey pattern', async () => {
    await expect(service.attach(RECEIPT_ID, 'receipts/x/y.jpg')).rejects.toBeInstanceOf(DomainException);
  });
});
