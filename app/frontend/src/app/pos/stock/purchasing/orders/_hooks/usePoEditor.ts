"use client";

import type { CreatePurchaseOrder, StockListItem, PurchaseOrder } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cancelPurchaseOrder, createPurchaseOrder, updatePurchaseOrder } from "@/lib/api/purchasing";
import { usePoClosed } from "../../_hooks/usePoClosed";
import { isRefusal, usePurchasingWrite } from "../../_hooks/usePurchasingWrite";
import { checkPo, draftFromPo, EMPTY_PO, lineFromItem, type PoDraft, type PoLineDraft } from "../../_lib/po-form";

const LIST = "/pos/stock/purchasing/orders";

/** P-5: the draft, its checks, บันทึกร่าง (POST new / PATCH existing) and ลบร่าง / ยกเลิกใบสั่งซื้อ. */
export function usePoEditor(po: PurchaseOrder | null) {
  const router = useRouter();
  const client = useQueryClient();
  const write = usePurchasingWrite();
  const closed = usePoClosed();
  const [draft, setDraft] = useState<PoDraft>(() => (po ? draftFromPo(po) : EMPTY_PO));
  const [baseline, setBaseline] = useState<PoDraft>(draft);
  const [feedback, setFeedback] = useState<{ tried: boolean; formError: string | null }>({ tried: false, formError: null });
  const check = checkPo(draft);

  const failed = (error: unknown) => {
    if (isRefusal(error) && error.code === "PO_NOT_OPEN") closed();
    else if (isRefusal(error) && error.status === 400) setFeedback({ tried: true, formError: error.message });
    else write.failed(error);
  };

  const saving = useMutation({
    mutationFn: (body: CreatePurchaseOrder) => (po ? updatePurchaseOrder(po.id, body) : createPurchaseOrder(body)),
    onSuccess: async (saved) => {
      toast.success(saved.status === "draft" ? "บันทึกร่างแล้ว" : "บันทึกแล้ว", { description: saved.poNo });
      const next = draftFromPo(saved);
      setDraft(next);
      setBaseline(next);
      client.setQueryData(["purchasing", "orders", saved.id], saved);
      if (!po) router.replace(`${LIST}/${saved.id}`);
      await write.refresh();
    },
    onError: failed,
  });

  const cancelling = useMutation({
    mutationFn: (id: string) => cancelPurchaseOrder(id),
    onSuccess: async (cancelled) => {
      toast.success(`ยกเลิก ${cancelled.poNo} แล้ว`);
      router.push(LIST);
      await write.refresh();
    },
    onError: failed,
  });

  const update = (change: (current: PoDraft) => PoDraft) => setDraft(change);
  return {
    draft,
    check,
    tried: feedback.tried,
    formError: feedback.formError,
    dirty: JSON.stringify(draft) !== JSON.stringify(baseline),
    pending: saving.isPending || cancelling.isPending,
    setSupplier: (supplierId: string) => update((current) => ({ ...current, supplierId })),
    setNote: (note: string) => update((current) => ({ ...current, note })),
    addItem: (item: StockListItem) => update((current) => ({ ...current, lines: [...current.lines, lineFromItem(item)] })),
    setLine: (id: string, patch: Partial<PoLineDraft>) =>
      update((current) => ({ ...current, lines: current.lines.map((line) => (line.inventoryItemId === id ? { ...line, ...patch } : line)) })),
    removeLine: (id: string) => update((current) => ({ ...current, lines: current.lines.filter((line) => line.inventoryItemId !== id) })),
    save: () => {
      setFeedback({ tried: true, formError: null });
      if (check.body) saving.mutate(check.body);
    },
    cancel: () => {
      if (po) cancelling.mutate(po.id);
    },
  };
}

export type PoEditorState = ReturnType<typeof usePoEditor>;
