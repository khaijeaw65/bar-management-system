"use client";

import type { PurchaseOrder } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { sendPurchaseOrder, unsendPurchaseOrder } from "@/lib/api/purchasing";
import { usePoClosed } from "../../_hooks/usePoClosed";
import { isRefusal, usePurchasingWrite } from "../../_hooks/usePurchasingWrite";

const UNDO_TIMEOUT_MS = 8000;

interface Sheet {
  message: string;
  /** The undo is offered only when this tap moved the PO from draft (P-6). */
  undoable: boolean;
}

/** P-6: send → the sheet with the server's message → copy (or share) → Toast with เลิกทำ (unsend). */
export function useSendPo(po: PurchaseOrder) {
  const write = usePurchasingWrite();
  const closed = usePoClosed();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const onError = (error: unknown) => (isRefusal(error) && error.code === "PO_NOT_OPEN" ? closed() : write.failed(error));

  const unsending = useMutation({
    mutationFn: () => unsendPurchaseOrder(po.id),
    onSuccess: async () => {
      toast.success(`${po.poNo} กลับเป็นร่างแล้ว`);
      await write.refresh();
    },
    onError,
  });

  const sending = useMutation({
    mutationFn: () => sendPurchaseOrder(po.id),
    onSuccess: async (result) => {
      setCopyFailed(false);
      setSheet({ message: result.message, undoable: po.status === "draft" });
      await write.refresh();
    },
    onError,
  });

  const finish = (title: string, description?: string) => {
    const undoable = sheet?.undoable ?? false;
    setSheet(null);
    const key = toast.success(title, {
      description,
      timeout: undoable ? UNDO_TIMEOUT_MS : undefined,
      actionProps: undoable ? { children: "เลิกทำ", onPress: () => { toast.close(key); unsending.mutate(); } } : undefined,
    });
  };

  return {
    sheet,
    copyFailed,
    pending: sending.isPending,
    send: () => sending.mutate(),
    copy: async (select: () => void) => {
      if (!sheet) return;
      try {
        await navigator.clipboard.writeText(sheet.message);
      } catch {
        // P-6: the browser refused the clipboard — select the text so the manager can copy it by hand.
        setCopyFailed(true);
        select();
        return;
      }
      finish(`คัดลอกแล้ว · ${po.poNo} ส่งแล้ว`, "วางในแชท LINE ได้เลย");
    },
    /** "แชร์…" (only where navigator.share exists); a cancelled share is silent (P-6). */
    share: async () => {
      if (!sheet) return;
      try {
        await navigator.share({ text: sheet.message });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setCopyFailed(true);
        return;
      }
      finish(`${po.poNo} ส่งแล้ว`);
    },
    dismiss: () => finish(`${po.poNo} ส่งแล้ว`),
  };
}

export type SendState = ReturnType<typeof useSendPo>;
