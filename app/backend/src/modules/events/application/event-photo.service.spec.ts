import { beforeEach, describe, expect, it } from 'vitest';
import { asStorage, FakeStorage } from '../../../../test/fake-storage.js';
import { EventPhotoService } from './event-photo.service.js';

const TMP_KEY = 'tmp/0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b11.png';
const MB = 1024 * 1024;

describe('EventPhotoService', () => {
  let storage: FakeStorage;
  let photos: EventPhotoService;

  beforeEach(() => {
    storage = new FakeStorage();
    photos = new EventPhotoService(asStorage(storage));
  });

  it('copies a checked upload into its folder with the type extension', async () => {
    storage.upload(TMP_KEY, MB, 'image/png');
    const photo = await photos.attach('venue/gallery', TMP_KEY);
    expect(photo).toEqual({ key: expect.stringMatching(/^venue\/gallery\/[0-9a-f-]{36}\.png$/), tmpKey: TMP_KEY });
    expect(storage.keys('venue/')).toEqual([photo.key]);
  });

  it.each([
    ['a key that is not an upload slot', () => undefined, 'venue/cover/x.jpg'],
    ['a missing upload', () => undefined, TMP_KEY],
    ['an object over 5 MB', () => storage.upload(TMP_KEY, 5 * MB + 1, 'image/png'), TMP_KEY],
    ['a type outside the three', () => storage.upload(TMP_KEY, MB, 'text/plain'), TMP_KEY],
  ])('refuses %s with 400', async (_label, arrange, key) => {
    arrange();
    await expect(photos.attach('venue/cover', key)).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
  });

  it('picks the next key: null removes, an attached upload replaces, the stored key keeps, anything else is refused', () => {
    const attached = { key: 'venue/cover/new.png', tmpKey: TMP_KEY };
    expect(photos.nextKey(null, 'venue/cover/old.png', null)).toBeNull();
    expect(photos.nextKey(TMP_KEY, 'venue/cover/old.png', attached)).toBe('venue/cover/new.png');
    expect(photos.nextKey('venue/cover/old.png', 'venue/cover/old.png', null)).toBe('venue/cover/old.png');
    expect(() => photos.nextKey('venue/cover/other.png', 'venue/cover/old.png', null)).toThrow();
  });

  it('shows no URL when signing fails, and ignores a failed delete', async () => {
    storage.failRead = true;
    await expect(photos.urlFor('venue/cover/a.png')).resolves.toBeNull();
    storage.failRemove = true;
    await expect(photos.release('venue/cover/a.png')).resolves.toBeUndefined();
  });
});
