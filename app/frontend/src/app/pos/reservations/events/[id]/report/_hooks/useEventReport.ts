"use client";

import { useQuery } from "@tanstack/react-query";
import { getEventReport } from "@/lib/api/events";

export function useEventReport(id: string) {
  return useQuery({ queryKey: ["events", "report", id], queryFn: () => getEventReport(id), retry: false });
}
