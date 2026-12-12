"use client";

import type { StockOverrideRow } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { checkStockOverride } from "@/lib/api/inventory";
import { ApiError } from "@/lib/api/errors";
import { OVERRIDES_KEY } from "../../_hooks/useStockOverrides";

const NOTE_LIMIT = 500;

// P-5: success and 404 close the dialog and refetch; another 4xx shows the server's message under the note;
// a network failure or 5xx keeps the dialog for another tap (the check is idempotent, so a retry is safe).
export function useCheckOverride(row: StockOverrideRow, onClose: () => void) {
  const client = useQueryClient();
  const [note, setNote] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const noteError = note.trim().length > NOTE_LIMIT ? "หมายเหตุยาวเกิน 500 ตัวอักษร" : serverError;

  const mutation = useMutation({
    mutationFn: () => checkStockOverride(row.id, note.trim() ? { note: note.trim() } : {}),
    onSuccess: async () => {
      toast.success("ตรวจแล้ว", { description: row.itemName });
      onClose();
      await client.invalidateQueries({ queryKey: OVERRIDES_KEY });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 404) {
        toast.danger("ไม่พบรายการนี้", { description: "รายการอาจถูกลบไปแล้ว" });
        onClose();
        await client.invalidateQueries({ queryKey: OVERRIDES_KEY });
        return;
      }
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        setServerError(error.message);
        return;
      }
      toast.danger("บันทึกไม่สำเร็จ", { description: "ยังไม่ได้บันทึก — กดอีกครั้ง" });
    },
  });

  return {
    note,
    noteError,
    pending: mutation.isPending,
    changeNote: (value: string) => {
      setNote(value);
      setServerError(null);
    },
    submit: () => {
      if (note.trim().length <= NOTE_LIMIT) mutation.mutate();
    },
  };
}
