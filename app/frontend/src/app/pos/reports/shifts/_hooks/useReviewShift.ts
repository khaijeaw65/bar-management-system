"use client";

import type { ReviewShiftBody, ShiftDetail } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { ApiError } from "@/lib/api/errors";
import { reviewShift } from "@/lib/api/shifts";
import { formatShortDate } from "@/lib/utils/business-date";
import { SHIFT_LIST_KEY } from "./useShiftHistory";
import { shiftDetailKey } from "./useShiftDetail";

/** P-4 / AC 10: one POST per tap; success invalidates the detail and the list; failures keep the dialog open. */
export function useReviewShift(detail: ShiftDetail, onDone: () => void) {
  const client = useQueryClient();
  const busy = useRef(false);
  const { shift, summary } = detail;

  const mutation = useMutation({
    mutationFn: (body: ReviewShiftBody) => reviewShift(shift.id, body),
    onSuccess: () => {
      const unchecked = summary.manualUnchecked;
      toast.success(`ตรวจทานกะ ${formatShortDate(shift.businessDate)} แล้ว`, {
        description: unchecked > 0 ? `ล็อกแล้ว — ยังมี ${unchecked} รายการที่ยังไม่ตรวจ` : undefined,
      });
      onDone();
      void client.invalidateQueries({ queryKey: shiftDetailKey(shift.id) });
      void client.invalidateQueries({ queryKey: SHIFT_LIST_KEY });
    },
    onError: (error) => {
      const notClosed = error instanceof ApiError && error.code === "SHIFT_NOT_CLOSED";
      toast.danger(notClosed ? "ยังไม่ปิดกะนี้ ตรวจทานไม่ได้" : "ตรวจทานไม่สำเร็จ ลองอีกครั้ง");
    },
  });

  return {
    isPending: mutation.isPending,
    review: (body: ReviewShiftBody) => {
      if (busy.current) return;
      busy.current = true;
      mutation.mutate(body, {
        onSettled: () => {
          busy.current = false;
        },
      });
    },
  };
}
