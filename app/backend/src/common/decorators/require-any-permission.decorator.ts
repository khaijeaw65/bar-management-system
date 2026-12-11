import { SetMetadata, type CustomDecorator } from '@nestjs/common';
import type { PermissionCode } from '@bar/contracts';
import { ANY_PERMISSIONS_KEY } from '../guards/permissions.guard.js';

/**
 * @RequireAnyPermission('inventory:manage', 'inventory:open_container')
 * The caller needs at least one listed code (BRIEF-102 P-1). The first parameter makes an empty list a type error,
 * so a route can never be "guarded" by nothing. Next to @RequirePermissions on the same route, both must pass.
 */
export const RequireAnyPermission = (first: PermissionCode, ...rest: PermissionCode[]): CustomDecorator<string> =>
  SetMetadata(ANY_PERMISSIONS_KEY, [first, ...rest]);
