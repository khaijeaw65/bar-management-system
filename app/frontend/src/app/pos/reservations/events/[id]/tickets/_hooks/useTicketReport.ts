"use client";

import { useQuery } from "@tanstack/react-query";
import { getTicketReport } from "@/lib/api/ticket-door";

export function useTicketReport(id: string) {
  return useQuery({ queryKey: ["events", "ticket-report", id], queryFn: () => getTicketReport(id), retry: false });
}
