"use client";

import { useQuery } from "@tanstack/react-query";
import { getShift } from "@/lib/api/shifts";

export const shiftDetailKey = (id: string) => ["shift", "detail", id] as const;

/** P-3: GET /shifts/:id; a 404 is shown as ไม่พบกะ, so no retry. */
export function useShiftDetail(id: string) {
  return useQuery({ queryKey: shiftDetailKey(id), queryFn: () => getShift(id), retry: false });
}
