"use client";

import type { CurrentShift } from "@bar/contracts";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/errors";
import { CURRENT_SHIFT_KEY, getCurrentShift } from "@/lib/api/shifts";

export function isNoOpenShift(error: unknown): boolean {
  return error instanceof ApiError && error.code === "NO_OPEN_SHIFT";
}

/** P-3: 409 NO_OPEN_SHIFT is the open state (null), not an error; every other failure still throws. */
async function loadCurrentShift(): Promise<CurrentShift | null> {
  try {
    return await getCurrentShift();
  } catch (error) {
    if (isNoOpenShift(error)) return null;
    throw error;
  }
}

/** P-3 / P-4: one query, refetched on window focus and after writes; no polling. Paused while the page holds a closed-elsewhere snapshot. */
export function useCurrentShift(enabled: boolean) {
  return useQuery({
    queryKey: CURRENT_SHIFT_KEY,
    queryFn: loadCurrentShift,
    retry: false,
    refetchOnWindowFocus: true,
    enabled,
  });
}
