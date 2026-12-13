"use client";

import type { Reservation } from "@bar/contracts";
import { useState } from "react";
import { useRequestActions } from "@/hooks/useRequestActions";
import { useWholeBarNight } from "@/hooks/useWholeBarNight";
import {
  noticeOf,
  overlapItems,
  toWholeBarBody,
  WHOLE_BAR_TAKEN,
  wholeBarBlocked,
  type WholeBarErrors,
  type WholeBarValues,
} from "@/lib/reservations/confirm";

// BRIEF-129 P-5, P-6: the whole-bar form. It lives in the host, so the amounts and what was done survive the
// cancel / edit dialogs opened from the overlap list.
export function useWholeBarConfirm(row: Reservation, onFinished: () => void) {
  const [values, setValues] = useState<WholeBarValues>({ fee: "", deposit: "" });
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const requests = useRequestActions(onFinished);
  const night = useWholeBarNight(row);

  const checked = toWholeBarBody(values);
  const errors: WholeBarErrors = tried && "errors" in checked ? checked.errors : {};
  const blocked = wholeBarBlocked(night.overlaps);
  const items = blocked ? [] : overlapItems(night.overlaps, requests.refusal?.kind === "overlaps" ? requests.refusal.entries : []);
  const notice = blocked ? WHOLE_BAR_TAKEN : noticeOf(requests.refusal);
  // A ticketed event or a booked whole bar blocks the night; the list must be empty first (P-6).
  const conflict = blocked || requests.refusal?.kind === "blocked";
  const canConfirm = !night.loading && items.length === 0 && !conflict && !requests.busy && !requests.taken;

  return {
    values,
    errors,
    night,
    items,
    notice,
    done,
    requests,
    canConfirm,
    canDecline: !requests.busy && !requests.taken,
    update: (patch: Partial<WholeBarValues>) => setValues((current) => ({ ...current, ...patch })),
    record: (action: string) => setDone((current) => [...current, action]),
    submit: () => {
      if (!canConfirm) return;
      setTried(true);
      if ("body" in checked) requests.confirmWholeBar(row, checked.body);
    },
    decline: () => {
      if (!requests.busy && !requests.taken) requests.decline(row);
    },
  };
}

export type WholeBarConfirmState = ReturnType<typeof useWholeBarConfirm>;
