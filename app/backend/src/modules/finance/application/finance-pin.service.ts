import { Injectable } from '@nestjs/common';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { PermissionResolver } from '../../iam/application/permission-resolver.service.js';
import { PinThrottleService } from '../../iam/application/pin-throttle.service.js';
import { StaffPinService } from '../../iam/application/staff-pin.service.js';
import type { IFinanceApproval } from './finance-service.types.js';

/** P-6: the void / comp PIN parts, unchanged — any active staff whose PIN matches and who holds finance:manage. */
@Injectable()
export class FinancePinService {
  public constructor(
    private readonly pinThrottleService: PinThrottleService,
    private readonly staffPinService: StaffPinService,
    private readonly permissionResolver: PermissionResolver,
    private readonly clock: Clock,
  ) {}

  public async approve(callerId: string, pin: string): Promise<IFinanceApproval> {
    await this.pinThrottleService.assertNotLocked(callerId);
    const approvedBy = await this.verifyEntitledPin(callerId, pin);
    await this.pinThrottleService.reset(callerId);
    return this.buildApproval(approvedBy);
  }

  private async verifyEntitledPin(callerId: string, pin: string): Promise<string> {
    const matched = await this.staffPinService.findActiveStaffByPin(pin);
    if (!matched) return await this.failPin(callerId);
    const permissions = await this.permissionResolver.effectiveFor(matched.id, this.clock.now());
    if (!permissions.has('finance:manage')) return await this.failPin(callerId);
    return matched.id;
  }

  private buildApproval(approvedBy: string): IFinanceApproval {
    return { approvedBy, approvedAt: this.clock.now() };
  }

  // The throttle counts against the caller, as the void / comp check does.
  private async failPin(callerId: string): Promise<never> {
    await this.pinThrottleService.recordFailure(callerId);
    throw new DomainException('PIN_INVALID', 'PIN ไม่ถูกต้อง', 422);
  }
}
