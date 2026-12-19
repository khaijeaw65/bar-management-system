import { useMyPermissions } from './useMyPermissions';

/** `ticket:check_in` for the door screens: loading until `/me/permissions` answers. */
export function useDoorAccess(): 'loading' | 'allowed' | 'denied' {
  const { data } = useMyPermissions();
  if (!data) return 'loading';
  return data.permissions.includes('ticket:check_in') ? 'allowed' : 'denied';
}
