"use client";

import type { MarkReceiptPaid, Receipt } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { cancelReceipt, markReceiptPaid } from "@/lib/api/purchasing";
import { isRefusal, usePurchasingWrite } from "../../_hooks/usePurchasingWrite";
import { receiptLabel } from "../../_lib/labels";

/** P-11: จ่ายแล้ว (mark paid) and ยกเลิกใบรับ (cancel, or the blocked dialog on RECEIPT_CANCEL_BLOCKED). */
export function useReceiptActions() {
  const write = usePurchasingWrite();
  const [paying, setPaying] = useState<Receipt | null>(null);
  const [cancelling, setCancelling] = useState<Receipt | null>(null);
  const [blocked, setBlocked] = useState<{ label: string; message: string } | null>(null);

  const marking = useMutation({
    mutationFn: (input: { receipt: Receipt; body: MarkReceiptPaid }) => markReceiptPaid(input.receipt.id, input.body),
    onSuccess: async (paid) => {
      toast.success(`บันทึกจ่ายแล้ว · ${receiptLabel(paid)}`);
      setPaying(null);
      await write.refresh(true);
    },
    onError: write.failed,
  });

  const cancel = useMutation({
    mutationFn: (receipt: Receipt) => cancelReceipt(receipt.id),
    onSuccess: async (cancelled) => {
      toast.success(`ยกเลิกใบรับ ${receiptLabel(cancelled)} แล้ว`);
      setCancelling(null);
      await write.refresh(true);
    },
    onError: (error, receipt) => {
      setCancelling(null);
      if (isRefusal(error) && error.code === "RECEIPT_CANCEL_BLOCKED") setBlocked({ label: receiptLabel(receipt), message: error.message });
      else write.failed(error);
    },
  });

  return {
    paying,
    cancelling,
    blocked,
    pending: marking.isPending || cancel.isPending,
    askPay: setPaying,
    askCancel: setCancelling,
    close: () => {
      setPaying(null);
      setCancelling(null);
      setBlocked(null);
    },
    markPaid: (receipt: Receipt, body: MarkReceiptPaid) => marking.mutate({ receipt, body }),
    confirmCancel: (receipt: Receipt) => cancel.mutate(receipt),
  };
}

export type ReceiptActions = ReturnType<typeof useReceiptActions>;
