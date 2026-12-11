import { UuidSchema } from '@bar/contracts';
import { DomainException } from '../domain-exception.js';

export function requireUuid(id: string, message: string): string {
  const parsed = UuidSchema.safeParse(id);
  if (!parsed.success) throw new DomainException('NOT_FOUND', message, 404);
  return parsed.data;
}

export function staffAccess(permission: string): string {
  return `Permission: ${permission}. Access token from the access_token cookie, or Authorization: Bearer.`;
}

/** BRIEF-102 P-1: the OpenAPI wording for a route guarded by @RequireAnyPermission. */
export function staffAccessAnyOf(permissions: readonly string[]): string {
  return `Permission: any of ${permissions.join(', ')}. Access token from the access_token cookie, or Authorization: Bearer.`;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
