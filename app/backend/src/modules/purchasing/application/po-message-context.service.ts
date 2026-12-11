import { Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { DomainException } from '../../../common/domain-exception.js';
import { StaffUserService } from '../../iam/application/staff-user.service.js';
import { VenueSettingsService } from '../../venue/application/venue-settings.service.js';
import type { IPoMessageContext } from '../domain/purchasing.types.js';

@Injectable()
export class PoMessageContextService {
  public constructor(
    private readonly venueSettingsService: VenueSettingsService,
    private readonly staffUserService: StaffUserService,
    private readonly cls: ClsService,
  ) {}

  public async load(): Promise<IPoMessageContext> {
    const senderDisplayName = await this.loadSenderDisplayName();
    const venue = await this.venueSettingsService.get();
    return { venueName: venue.name, senderDisplayName };
  }

  private async loadSenderDisplayName(): Promise<string> {
    const userId = this.requireUserId();
    const staff = await this.staffUserService.findActiveById(userId);
    if (!staff) throw new DomainException('FORBIDDEN', 'ไม่มีสิทธิ์ใช้งานส่วนนี้', 403);
    return staff.displayName;
  }

  private requireUserId(): string {
    const userId: unknown = this.cls.get('userId');
    if (typeof userId !== 'string' || userId.length === 0) {
      throw new DomainException('FORBIDDEN', 'ไม่มีสิทธิ์ใช้งานส่วนนี้', 403);
    }
    return userId;
  }
}
