"use client";

import { TicketSlipSchema, type TicketHold, type TicketSlip } from "@bar/contracts";
import { useMutation } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { sendTicketSlip } from "@/lib/api/public";
import { resizeSlipImage } from "@/lib/payment/resize-slip-image";
import { SLIP_COPY } from "@/lib/payment/slip-copy";
import { dropHold } from "../_lib/hold-storage";
import { slipRefusal, type SlipNotice } from "../_lib/ticket-refusal";

const localNotice = (title: string): SlipNotice => ({ status: "danger", title, body: null, contact: false, ended: false });

/** A 200 opens the e-ticket; an unknown hold goes back to the form; sold out ends the hold (P-3, P-5). */
function useSlipMutation(hold: TicketHold, onGone: () => void) {
  const router = useRouter();
  return useMutation({
    mutationFn: (body: TicketSlip) => sendTicketSlip(hold.id, body),
    onSuccess: (purchase) => {
      dropHold(hold.eventId);
      router.push(`/events/${hold.eventId}/tickets/${encodeURIComponent(purchase.eTicketToken)}` as Route);
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      if (error.code === "NOT_FOUND") onGone();
      if (error.code === "HOLD_EXPIRED_SOLD_OUT") dropHold(hold.eventId);
    },
  });
}

/** P-5: a picked or dropped image is resized, checked and sent at once. */
export function useTicketSlip(hold: TicketHold, onGone: () => void) {
  const mutation = useSlipMutation(hold, onGone);
  const [reading, setReading] = useState(false);
  const [localProblem, setLocalProblem] = useState<string | undefined>(undefined);

  const sendImage = (image: string) => {
    const parsed = TicketSlipSchema.safeParse({ image });
    if (parsed.success) mutation.mutate(parsed.data);
    else setLocalProblem(parsed.error.issues.map((issue) => issue.message).join(" · "));
  };

  const pick = (file: Blob) => {
    setReading(true);
    setLocalProblem(undefined);
    mutation.reset();
    void resizeSlipImage(file)
      .then(sendImage, () => setLocalProblem(SLIP_COPY.SLIP_INVALID))
      .finally(() => setReading(false));
  };

  const refused = mutation.error ? slipRefusal(mutation.error, hold.amount) : null;
  return {
    pick,
    notice: localProblem === undefined ? refused : localNotice(localProblem),
    // Still busy after a 200, until the e-ticket page has opened.
    busy: reading || mutation.isPending || mutation.isSuccess,
  };
}
