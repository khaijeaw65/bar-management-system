import { useQuery } from '@tanstack/react-query';
import { getVisit } from '../lib/api/visits';

export function visitKey(visitId: string) {
  return ['visits', visitId] as const;
}

export function useVisit(visitId: string | null, enabled = true) {
  return useQuery({
    queryKey: visitKey(visitId ?? ''),
    queryFn: () => {
      if (!visitId) throw new Error('Visit id is required');
      return getVisit(visitId);
    },
    enabled: enabled && visitId !== null,
  });
}
