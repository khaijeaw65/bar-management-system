"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { adjustStock } from "@/lib/api/inventory";
import { generateUuid } from "@/lib/utils/uuid";
import { checkAdjust, quantityDisplay, type AdjustContext, type AdjustDraft } from "../_lib/loss-forms";
import { isRetryable, useLossWrite } from "./useLossWrite";

interface Feedback {
  tried: boolean;
  /** P-8: a server 400 / 409 is shown above the buttons, the form kept. */
  formError: string | null;
}

/** P-8: one clientKey per open drawer, kept on failure; refetch the detail, the loss list and the stock list. */
export function useAdjustForm(id: string, ctx: AdjustContext & { name: string }, onClose: () => void) {
  const [draft, setDraft] = useState<AdjustDraft>({ direction: "out", containers: "", rest: "", reason: "spill", note: "" });
  const [feedback, setFeedback] = useState<Feedback>({ tried: false, formError: null });
  const [clientKey] = useState(generateUuid);
  const write = useLossWrite();
  const check = checkAdjust(draft, ctx, clientKey);
  const mutation = useMutation({
    mutationFn: (body: NonNullable<typeof check.body>) => adjustStock(id, body),
    onSuccess: async (_result, body) => {
      write.saved("ปรับยอดแล้ว", `${ctx.name} · ${body.direction === "out" ? "−" : "+"}${quantityDisplay(body.qty, ctx)}`);
      onClose();
      await write.refresh(true);
    },
    onError: (error) => {
      if (isRetryable(error)) {
        write.failed("ปรับยอดไม่สำเร็จ", error);
        return;
      }
      setFeedback((now) => ({ ...now, formError: error instanceof ApiError ? error.message : null }));
    },
  });

  return {
    draft,
    check,
    feedback,
    pending: mutation.isPending,
    set: (patch: Partial<AdjustDraft>) => {
      setDraft((now) => ({ ...now, ...patch }));
      setFeedback((now) => ({ ...now, formError: null }));
    },
    save: () => {
      setFeedback((now) => ({ ...now, tried: true }));
      if (check.body) mutation.mutate(check.body);
    },
  };
}
