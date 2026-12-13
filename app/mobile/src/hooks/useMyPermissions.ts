import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { PermissionCode } from '@bar/contracts';
import { getMyPermissions } from '../lib/api/me';

export const PERMISSIONS_KEY = ['me', 'permissions'] as const;

/** `/me/permissions`, refetched whenever the app comes back to the foreground (queue·8). */
export function useMyPermissions() {
  const query = useQuery({ queryKey: PERMISSIONS_KEY, queryFn: getMyPermissions });
  const { refetch } = query;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refetch();
      }
    });
    return () => sub.remove();
  }, [refetch]);

  const canUpdateStatus = query.data?.permissions.includes('orders:update_status') === true;
  const canReadTables = query.data?.permissions.includes('tables:read') === true;
  return { ...query, canUpdateStatus, canReadTables };
}

/**
 * `orders:create` for the "+ ออเดอร์" gate (BRIEF-075). Reads the same query without refetching on mount: the gate
 * remounts whenever the queue screen switches state, and the screen's own useMyPermissions keeps it fresh.
 */
export function useCanCreateOrders(): boolean {
  return useHasPermission('orders:create');
}

export function useCanCreatePayment(): boolean {
  return useHasPermission('payments:create');
}

/** `visits:open` for the seat sheet's free tiles (BRIEF-076); a 403 on open refetches this query. */
export function useCanOpenVisits(): boolean {
  return useHasPermission('visits:open');
}

export function useCanReadVisits(): boolean {
  return useHasPermission('visits:read');
}

function useHasPermission(code: PermissionCode): boolean {
  const query = useQuery({ queryKey: PERMISSIONS_KEY, queryFn: getMyPermissions, refetchOnMount: false });
  return query.isSuccess && query.data.permissions.includes(code);
}
