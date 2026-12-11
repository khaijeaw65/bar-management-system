import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { TABLES_KEY } from './useTables';

/** A burst of events (an order touches visit + ticket + seat) costs one `GET /tables` (Pre-decided). */
export const TABLES_REFETCH_DEBOUNCE_MS = 300;

/** Stable trigger: the socket effect depends on it, so it must never change identity. */
export function useTablesRefetch(): () => void {
  const queryClient = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void queryClient.invalidateQueries({ queryKey: TABLES_KEY });
    }, TABLES_REFETCH_DEBOUNCE_MS);
  }, [queryClient]);
}
