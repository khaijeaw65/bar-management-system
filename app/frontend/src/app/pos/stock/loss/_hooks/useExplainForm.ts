"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { explainLoss } from "@/lib/api/inventory";
import { subtractQty } from "@/lib/stock/loss";
import { UNIT_WORDS } from "@/lib/stock/quantity";
import { generateUuid } from "@/lib/utils/uuid";
import type { ExplainTarget } from "../_lib/loss-detail";
import { checkExplain, type ExplainContext, type ExplainDraft } from "../_lib/loss-forms";
import { REASON_LABELS } from "../_lib/reasons";
import { formatAmount } from "../../_lib/open-copy";
import { isRetryable, useLossWrite } from "./useLossWrite";

interface Feedback {
  tried: boolean;
  /** A server 400 goes under qty; any other 4xx above the buttons (P-7, Rev 4). */
  qtyError: string | null;
  formError: string | null;
}

/** P-7: one Idempotency-Key per open drawer, kept on failure; errors show after the first save. */
export function useExplainForm(target: ExplainTarget, ctx: ExplainContext & { name: string }, onClose: () => void) {
  const [draft, setDraft] = useState<ExplainDraft>({ qty: "", reason: "spill", note: "" });
  const [feedback, setFeedback] = useState<Feedback>({ tried: false, qtyError: null, formError: null });
  const [key] = useState(generateUuid);
  const write = useLossWrite();
  const check = checkExplain(draft, ctx);
  const mutation = useMutation({
    mutationFn: (body: NonNullable<typeof check.body>) => explainLoss(target.openId, body, key),
    onSuccess: async (saved) => {
      const unit = UNIT_WORDS[ctx.unit];
      const rest = formatAmount(subtractQty(target.unexplained, saved.qty));
      const what = `${REASON_LABELS[saved.reason]} ${formatAmount(saved.qty)} ${unit}`;
      write.saved("บันทึกเหตุผลแล้ว", `${ctx.name} ${target.label} · ${what} · หายไม่ทราบเหตุเหลือ ${rest} ${unit}`);
      onClose();
      await write.refresh(false);
    },
    onError: (error) => {
      if (isRetryable(error)) {
        write.failed("บันทึกเหตุผลไม่สำเร็จ", error);
        return;
      }
      const message = error instanceof ApiError ? error.message : null;
      const isQty = error instanceof ApiError && error.status === 400;
      setFeedback((now) => ({ ...now, qtyError: isQty ? message : null, formError: isQty ? null : message }));
    },
  });

  return {
    draft,
    check,
    feedback,
    pending: mutation.isPending,
    set: (patch: Partial<ExplainDraft>) => {
      setDraft((now) => ({ ...now, ...patch }));
      setFeedback((now) => ({ ...now, qtyError: null, formError: null }));
    },
    save: () => {
      setFeedback((now) => ({ ...now, tried: true }));
      if (check.body) mutation.mutate(check.body);
    },
  };
}
