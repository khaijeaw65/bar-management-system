"use client";

import type { StockCountCurrent, StockCountDraft } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { putCurrentCount, submitCurrentCount } from "@/lib/api/inventory";
import { ApiError } from "@/lib/api/errors";
import { formatInstantClock } from "@/lib/utils/business-date";
import { checkSheet, entryOf, initialEntries, sheetLines, type Entries, type SheetRow } from "../_lib/count-sheet";
import { CURRENT_COUNT_KEY } from "./useCountData";

export interface SheetAlert {
  title: string;
  body: string;
}

const refused = (error: unknown): error is ApiError => error instanceof ApiError && error.status >= 400 && error.status < 500;

// P-6 … P-8: the typed sheet, its draft save and its submit. A 409 / 404 means the count moved on elsewhere, so the
// current count is read again; another refusal shows the server's message; a network failure or 5xx toasts.
export function useCountSheet(rows: readonly SheetRow[], draft: StockCountDraft | null) {
  const client = useQueryClient();
  const [entries, setEntries] = useState<Entries>(() => initialEntries(rows, draft));
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [alert, setAlert] = useState<SheetAlert | null>(null);
  const check = checkSheet(rows, entries);
  // A count that moved on elsewhere: read it again and restart the sheet from it (a confirmed one reads null → empty).
  const refetch = async () => {
    await client.invalidateQueries({ queryKey: CURRENT_COUNT_KEY });
    const next = client.getQueryData<StockCountCurrent>(CURRENT_COUNT_KEY);
    if (next === undefined || (next !== null && next.status === "submitted")) return;
    setEntries(initialEntries(rows, next));
    setAlert(null);
  };

  const failed = async (error: unknown, title: string, failure: { title: string; body: string }) => {
    if (refused(error) && (error.status === 409 || error.status === 404)) return await refetch();
    if (refused(error)) return setAlert({ title, body: error.message });
    toast.danger(failure.title, { description: failure.body });
  };
  const blocked = () => {
    if (check.errors === 0) return false;
    const body = `${check.firstError} · รายการที่ไม่กรอก = ข้าม ไม่ปรับยอดรายการนั้น`;
    setAlert({ title: `แก้ ${check.errors} จุดก่อนส่ง · ยังไม่ได้นับ ${check.blank} รายการ`, body });
    return true;
  };

  const save = useMutation({
    mutationFn: () => putCurrentCount({ lines: sheetLines(rows, check) }),
    onSuccess: (saved) => {
      client.setQueryData(CURRENT_COUNT_KEY, saved);
      setSavedAt(formatInstantClock(new Date().toISOString()));
      setAlert(null);
      toast.success("บันทึกร่างแล้ว");
    },
    onError: (error) => failed(error, "บันทึกร่างไม่ได้", { title: "บันทึกร่างไม่สำเร็จ", body: "ยังไม่ได้บันทึก — กดอีกครั้ง" }),
  });
  const submit = useMutation({
    mutationFn: async () => {
      await putCurrentCount({ lines: sheetLines(rows, check) });
      return await submitCurrentCount();
    },
    onSuccess: (variance) => client.setQueryData(CURRENT_COUNT_KEY, variance),
    onError: (error) => failed(error, "ส่งยอดนับไม่ได้", { title: "ส่งยอดนับไม่สำเร็จ", body: "ยังไม่ได้ส่ง — กดอีกครั้ง" }),
  });

  return {
    entries,
    check,
    savedAt,
    alert,
    pending: save.isPending || submit.isPending,
    // An edit clears the Alert: it is recounted on the next บันทึกร่าง / ส่งยอดนับ.
    change: (id: string, field: "containers" | "rest", value: string) => {
      setEntries((before) => ({ ...before, [id]: { ...entryOf(before, id), [field]: value } }));
      setAlert(null);
    },
    saveDraft: () => {
      if (!blocked()) save.mutate();
    },
    submit: () => {
      if (!blocked()) submit.mutate();
    },
  };
}
