import { Controller, Get, Logger, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import type { PermissionCode } from '@bar/contracts';
import { vi } from 'vitest';
import { IamEnforcement } from '../../modules/iam/application/iam-enforcement.service.js';
import { PermissionResolver } from '../../modules/iam/application/permission-resolver.service.js';
import { RequireAnyPermission } from '../decorators/require-any-permission.decorator.js';
import { RequirePermissions } from '../decorators/require-permissions.decorator.js';
import { DomainException } from '../domain-exception.js';
import { PermissionsGuard } from './permissions.guard.js';

@Controller('probe')
class AnyOfController {
  @Get('either')
  @RequireAnyPermission('inventory:manage', 'inventory:open_container')
  public either(): string {
    return 'either';
  }

  @Get('both')
  @RequirePermissions('orders:read')
  @RequireAnyPermission('inventory:manage', 'inventory:open_container')
  public both(): string {
    return 'both';
  }
}

@Controller('scoped')
@RequirePermissions('orders:read')
class ScopedController {
  @Get()
  @RequireAnyPermission('inventory:manage', 'inventory:open_container')
  public read(): string {
    return 'read';
  }
}

function contextFor(handler: () => string, controller: new () => object): ExecutionContext {
  return new ExecutionContextHost([{ user: { sub: 'staff-1' } }], controller, handler);
}

function guardFor(held: PermissionCode[], enforcing = true): PermissionsGuard {
  const resolver: PermissionResolver = Object.assign(Object.create(PermissionResolver.prototype), {
    effectiveFor: vi.fn().mockResolvedValue(new Set(held)),
  });
  const enforcement: IamEnforcement = Object.assign(Object.create(IamEnforcement.prototype), {
    isEnforcing: vi.fn().mockResolvedValue(enforcing),
  });
  return new PermissionsGuard(new Reflector(), resolver, enforcement);
}

async function refusal(guard: PermissionsGuard, context: ExecutionContext): Promise<unknown> {
  try {
    await guard.canActivate(context);
  } catch (error) {
    if (error instanceof DomainException) return { status: error.getStatus(), code: error.code, data: error.errorData };
    throw error;
  }
  throw new Error('expected a refusal');
}

describe('PermissionsGuard — @RequireAnyPermission (BRIEF-102 AC 6)', () => {
  const either = contextFor(AnyOfController.prototype.either, AnyOfController);

  it('passes when the caller holds one of the codes', async () => {
    await expect(guardFor(['inventory:open_container']).canActivate(either)).resolves.toBe(true);
    await expect(guardFor(['inventory:manage']).canActivate(either)).resolves.toBe(true);
  });

  it('refuses with every code as missing when none is held and IAM enforces', async () => {
    const refused = await refusal(guardFor(['orders:read']), either);
    expect(refused).toEqual({
      status: 403,
      code: 'FORBIDDEN',
      data: { missing: ['inventory:manage', 'inventory:open_container'] },
    });
  });

  it('passes with a warn log when none is held and IAM does not enforce yet', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await expect(guardFor([], false).canActivate(either)).resolves.toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('needs any of inventory:manage, inventory:open_container'));
    warn.mockRestore();
  });

  it('enforces both decorators on one handler', async () => {
    const both = contextFor(AnyOfController.prototype.both, AnyOfController);
    await expect(guardFor(['orders:read', 'inventory:open_container']).canActivate(both)).resolves.toBe(true);
    expect(await refusal(guardFor(['inventory:open_container']), both)).toMatchObject({
      data: { missing: ['orders:read'] },
    });
    expect(await refusal(guardFor(['orders:read']), both)).toMatchObject({
      data: { missing: ['inventory:manage', 'inventory:open_container'] },
    });
  });

  it('enforces a class @RequirePermissions together with a handler any-of', async () => {
    const scoped = contextFor(ScopedController.prototype.read, ScopedController);
    await expect(guardFor(['orders:read', 'inventory:manage']).canActivate(scoped)).resolves.toBe(true);
    expect(await refusal(guardFor(['inventory:manage']), scoped)).toMatchObject({
      data: { missing: ['orders:read'] },
    });
  });
});
