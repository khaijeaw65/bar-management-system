"use client";

import type { CreateReceipt } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createReceipt, createReceiptImageUploadUrl } from "@/lib/api/purchasing";
import { generateUuid } from "@/lib/utils/uuid";
import { usePhotoUpload } from "../../../menu/_hooks/usePhotoUpload";
import { savedToast } from "../_lib/receipt-copy";
import { checkReceipt, emptyCashLine, type CashLine, type FormLine, type ReceiptDraft, type ReceiveLine } from "../_lib/receipt-form";
import { usePoClosed } from "./usePoClosed";
import { isRefusal, usePurchasingWrite } from "./usePurchasingWrite";

/**
 * P-8 / P-9 / P-10: the draft, its checks, the photo and the save. One clientKey per opened form, kept across
 * retries (a lost answer may have saved), new after a success.
 */
export function useReceiptForm(initial: ReceiptDraft, poNo: string | null) {
  const router = useRouter();
  const write = usePurchasingWrite();
  const closed = usePoClosed();
  const [draft, setDraft] = useState(initial);
  const [meta, setMeta] = useState<{ clientKey: string; tried: boolean; formError: string | null }>(() => ({ clientKey: generateUuid(), tried: false, formError: null }));
  const [preview, setPreview] = useState<string | null>(null);
  const upload = usePhotoUpload(createReceiptImageUploadUrl, (photo) => {
    setDraft((current) => ({ ...current, photoKey: photo.key }));
    setPreview(photo.preview);
  });
  const check = checkReceipt(draft);

  const saving = useMutation({
    mutationFn: (body: CreateReceipt) => createReceipt(body),
    onSuccess: async (receipt) => {
      const copy = savedToast(receipt, draft, poNo);
      toast.success(copy.title, { description: copy.description });
      setMeta({ clientKey: generateUuid(), tried: false, formError: null });
      router.push(`/pos/stock/purchasing/receipts?new=${receipt.id}`);
      await write.refresh(true);
    },
    onError: (error) => {
      if (isRefusal(error) && error.code === "PO_NOT_OPEN") closed();
      else if (isRefusal(error) && error.status === 400) setMeta((current) => ({ ...current, tried: true, formError: error.message }));
      else write.failed(error);
    },
  });

  const update = (patch: Partial<ReceiptDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const mapLines = (change: (line: FormLine) => FormLine) => setDraft((current) => ({ ...current, lines: current.lines.map(change) }));
  return {
    draft,
    check,
    tried: meta.tried,
    formError: meta.formError,
    pending: saving.isPending,
    // P-10: a new pick drops the previous photo first, so a failed upload always saves photoKey null.
    photo: {
      state: upload.state,
      preview,
      pick: (file: File) => {
        setDraft((current) => ({ ...current, photoKey: null }));
        setPreview(null);
        return upload.pick(file);
      },
    },
    update,
    setReceiveLine: (key: string, patch: Partial<Pick<ReceiveLine, "got" | "price">>) =>
      mapLines((line) => (line.kind === "po" && line.key === key ? { ...line, ...patch } : line)),
    setCashLine: (key: string, patch: Partial<Pick<CashLine, "pick" | "qty" | "description" | "total">>) =>
      mapLines((line) => (line.kind === "cash" && line.key === key ? { ...line, ...patch } : line)),
    addLine: () => setDraft((current) => ({ ...current, lines: [...current.lines, emptyCashLine(generateUuid())] })),
    removeLine: (key: string) => setDraft((current) => ({ ...current, lines: current.lines.filter((line) => line.key !== key) })),
    save: () => {
      setMeta((current) => ({ ...current, tried: true, formError: null }));
      if (check.body && upload.state.status !== "uploading") saving.mutate({ clientKey: meta.clientKey, ...check.body });
    },
  };
}

export type ReceiptFormState = ReturnType<typeof useReceiptForm>;
