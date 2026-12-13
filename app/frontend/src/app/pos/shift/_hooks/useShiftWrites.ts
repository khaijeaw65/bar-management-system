"use client";

import type { CurrentShift, HandConfirmedItem, StockListItem } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { checkPayment, closeShift, CURRENT_SHIFT_KEY, sendRestockChecklist, uncheckPayment } from "@/lib/api/shifts";
import { formatTHB } from "@/lib/utils/format";
import { shiftClock } from "../_lib/shift-format";
import { isNoOpenShift } from "./useCurrentShift";

interface TickInput {
  row: HandConfirmedItem;
  on: boolean;
}

interface SendInput {
  items: StockListItem[];
  onSent: (ids: string[]) => void;
}

/** ② tick / untick, ③ send, ④ close (AC 8, 9, 12, 13). One request per tap (P-7); refetch after each (P-4). */
export function useShiftWrites(onClosedElsewhere: () => void) {
  const client = useQueryClient();
  const busy = useRef({ tick: false, send: false, close: false });
  const [closeFailed, setCloseFailed] = useState(false);
  const refetch = () => client.invalidateQueries({ queryKey: CURRENT_SHIFT_KEY });

  const failWith = (error: unknown, notify: () => void) => {
    if (isNoOpenShift(error)) onClosedElsewhere();
    else notify();
  };

  const tick = useMutation({
    mutationFn: ({ row, on }: TickInput) => (on ? checkPayment(row.paymentId) : uncheckPayment(row.paymentId)),
    onSuccess: (saved) => {
      client.setQueryData<CurrentShift | null>(CURRENT_SHIFT_KEY, (old) =>
        old ? { ...old, handConfirmed: old.handConfirmed.map((row) => (row.paymentId === saved.paymentId ? saved : row)) } : old,
      );
      void refetch();
    },
    onError: (error, { row }) =>
      failWith(error, () => toast.danger("ติ๊กไม่สำเร็จ", { description: `${row.tableLabel} ยังไม่ถูกบันทึก — ลองอีกครั้ง` })),
  });

  const send = useMutation({
    mutationFn: ({ items }: SendInput) => sendRestockChecklist(items.map((item) => item.id)),
    onSuccess: (result, { items, onSent }) => {
      const ids = [...result.requested, ...result.alreadyRequested];
      onSent(ids);
      const names = items.filter((item) => ids.includes(item.id)).map((item) => item.name);
      toast.success(`ส่ง ${ids.length} รายการไปหน้า ต้องสั่งแล้ว`, { description: names.join(" · ") });
      void refetch();
    },
    onError: (error) => failWith(error, () => toast.danger("ส่งไม่สำเร็จ ลองอีกครั้ง")),
  });

  const close = useMutation({
    mutationFn: closeShift,
    onSuccess: (detail) => {
      const unchecked = detail.summary.manualUnchecked;
      const total = `รวม ${formatTHB(detail.summary.total)}${unchecked > 0 ? ` · ยังไม่ตรวจ ${unchecked}` : ""}`;
      toast.success(`ปิดกะแล้ว · กะ ${shiftClock(detail.shift)}`, { description: total });
      void refetch();
    },
    onError: (error) => failWith(error, () => setCloseFailed(true)),
  });

  /** One write of a kind at a time: a double tap before the button disables sends nothing more. */
  const once = (kind: keyof typeof busy.current, run: (done: () => void) => void) => {
    if (busy.current[kind]) return;
    busy.current[kind] = true;
    run(() => {
      busy.current[kind] = false;
    });
  };

  return {
    tick: (input: TickInput) => once("tick", (done) => tick.mutate(input, { onSettled: done })),
    tickingId: tick.isPending ? tick.variables.row.paymentId : null,
    send: (input: SendInput) => once("send", (done) => send.mutate(input, { onSettled: done })),
    isSending: send.isPending,
    /** `after` runs when the request settles (the confirm dialog closes then, ·12 → ·13 / ·14). */
    close: (after: () => void) =>
      once("close", (done) => {
        setCloseFailed(false);
        close.mutate(undefined, {
          onSettled: () => {
            done();
            after();
          },
        });
      }),
    isClosing: close.isPending,
    closeFailed,
  };
}
