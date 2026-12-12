import { describe, expect, it, vi } from 'vitest';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { PermissionResolver } from '../../iam/application/permission-resolver.service.js';
import { PinThrottleService } from '../../iam/application/pin-throttle.service.js';
import { StaffPinService } from '../../iam/application/staff-pin.service.js';
import { FinancePinService } from './finance-pin.service.js';

const CALLER = '11111111-1111-4111-8111-111111111111';
const OWNER = '22222222-2222-4222-8222-222222222222';
const NOW = new Date('2026-12-12T08:00:00.000Z');

// Typed doubles built on the real prototypes (CORE-01: no `as unknown as`).
function fakeOf<T extends object>(prototype: T, members: Partial<T> = {}): T {
  return Object.assign(Object.create(prototype), members);
}

function build(match: { id: string } | null, codes: string[], locked = false) {
  const throttle = fakeOf(PinThrottleService.prototype, {
    assertNotLocked: locked
      ? vi.fn().mockRejectedValue(new DomainException('PIN_LOCKED', 'PIN ถูกล็อค กรุณารอ 5 นาที', 429))
      : vi.fn().mockResolvedValue(undefined),
    recordFailure: vi.fn().mockResolvedValue(undefined),
    reset: vi.fn().mockResolvedValue(undefined),
  });
  const staffPin = fakeOf(StaffPinService.prototype, {
    findActiveStaffByPin: vi.fn().mockResolvedValue(match === null ? null : { id: match.id, displayName: 'Beam' }),
  });
  const resolver = fakeOf(PermissionResolver.prototype, {
    effectiveFor: vi.fn().mockResolvedValue(new Set(codes)),
  });
  const clock = fakeOf(Clock.prototype, { now: () => NOW });
  return { throttle, staffPin, service: new FinancePinService(throttle, staffPin, resolver, clock) };
}

describe('FinancePinService', () => {
  it('approves with the PIN of anyone holding finance:manage and clears the caller throttle', async () => {
    const { throttle, service } = build({ id: OWNER }, ['finance:manage']);
    await expect(service.approve(CALLER, '1234')).resolves.toEqual({ approvedBy: OWNER, approvedAt: NOW });
    expect(throttle.reset).toHaveBeenCalledWith(CALLER);
    expect(throttle.recordFailure).not.toHaveBeenCalled();
  });

  it('refuses a PIN that matches nobody with 422 PIN_INVALID and counts the failure', async () => {
    const { throttle, service } = build(null, []);
    await expect(service.approve(CALLER, '0000')).rejects.toMatchObject({ code: 'PIN_INVALID', status: 422 });
    expect(throttle.recordFailure).toHaveBeenCalledWith(CALLER);
  });

  it('refuses the PIN of someone without finance:manage the same way', async () => {
    const { throttle, service } = build({ id: OWNER }, ['orders:void']);
    await expect(service.approve(CALLER, '5678')).rejects.toMatchObject({ code: 'PIN_INVALID', status: 422 });
    expect(throttle.recordFailure).toHaveBeenCalledWith(CALLER);
    expect(throttle.reset).not.toHaveBeenCalled();
  });

  it('answers 429 PIN_LOCKED to a locked-out caller without looking the PIN up', async () => {
    const { staffPin, throttle, service } = build({ id: OWNER }, ['finance:manage'], true);
    await expect(service.approve(CALLER, '1234')).rejects.toMatchObject({ code: 'PIN_LOCKED', status: 429 });
    expect(staffPin.findActiveStaffByPin).not.toHaveBeenCalled();
    expect(throttle.reset).not.toHaveBeenCalled();
  });
});
