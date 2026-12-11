import type { ClsService } from 'nestjs-cls';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DomainException } from '../../../common/domain-exception.js';
import type { StaffUserService } from '../../iam/application/staff-user.service.js';
import type { VenueSettingsService } from '../../venue/application/venue-settings.service.js';
import { PoMessageContextService } from './po-message-context.service.js';

describe('PoMessageContextService', () => {
  let service: PoMessageContextService;
  let venueSettings: { get: ReturnType<typeof vi.fn> };
  let staffUsers: { findActiveById: ReturnType<typeof vi.fn> };
  let cls: { get: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    venueSettings = { get: vi.fn().mockResolvedValue({ name: 'เดอะ ลอฟท์ บาร์' }) };
    staffUsers = {
      findActiveById: vi.fn().mockResolvedValue({
        id: 'staff-1',
        displayName: 'Beam',
        avatarUrl: null,
        isActive: true,
      }),
    };
    cls = { get: vi.fn().mockReturnValue('staff-1') };
    service = new PoMessageContextService(
      venueSettings as unknown as VenueSettingsService,
      staffUsers as unknown as StaffUserService,
      cls as unknown as ClsService,
    );
  });

  it('loads venue name and active sender displayName', async () => {
    expect(await service.load()).toEqual({
      venueName: 'เดอะ ลอฟท์ บาร์',
      senderDisplayName: 'Beam',
    });
  });

  it('throws 403 FORBIDDEN when caller is inactive or missing from CLS', async () => {
    staffUsers.findActiveById.mockResolvedValueOnce(null);
    await expect(service.load()).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    });

    cls.get.mockReturnValueOnce(undefined);
    await expect(service.load()).rejects.toBeInstanceOf(DomainException);
  });
});
