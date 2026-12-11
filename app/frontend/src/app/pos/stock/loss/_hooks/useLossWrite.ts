"use client";

import { toast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, isPermissionDenied } from "@/lib/api/errors";

// A lost connection (status 0), a server fault or an unreadable answer may or may not have saved: the same key makes
// a retry safe, so the form stays and the Toast asks for another tap (P-7, P-8). Only a refusal the server explained
// (a 4xx) is shown in the form instead — the rule of useContainerOpen.
export function isRetryable(error: unknown): boolean {
  return !(error instanceof ApiError && error.status >= 400 && error.status < 500);
}

/** The refetches and Toasts both drawers share. */
export function useLossWrite() {
  const client = useQueryClient();
  return {
    refresh: async (withStock: boolean) => {
      await client.invalidateQueries({ queryKey: ["inventory", "loss"] });
      if (withStock) await client.invalidateQueries({ queryKey: ["inventory", "items"] });
    },
    failed: (title: string, error: unknown) => {
      if (isPermissionDenied(error)) return;
      toast.danger(title, { description: "ยังไม่ได้บันทึก — กดบันทึกอีกครั้ง" });
    },
    saved: (title: string, description: string) => toast.success(title, { description }),
  };
}
