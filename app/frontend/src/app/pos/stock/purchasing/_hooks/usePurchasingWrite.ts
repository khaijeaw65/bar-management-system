"use client";

import { toast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, isPermissionDenied } from "@/lib/api/errors";

/** A refusal the server explained (4xx) is final; a lost connection or a 5xx may be retried. */
export function isRefusal(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}

/** P-2: every purchasing write refetches ["purchasing"]; a receipt write also ["inventory"]. */
export function usePurchasingWrite() {
  const client = useQueryClient();
  return {
    refresh: async (withStock = false) => {
      await client.invalidateQueries({ queryKey: ["purchasing"] });
      if (withStock) await client.invalidateQueries({ queryKey: ["inventory"] });
    },
    /** Network / 5xx → one Toast; a 403 with `missing` is already toasted by the app. */
    failed: (error: unknown) => {
      if (!isPermissionDenied(error)) toast.danger("บันทึกไม่สำเร็จ ลองอีกครั้ง");
    },
  };
}
