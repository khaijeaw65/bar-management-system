"use client";

import type { Reservation } from "@bar/contracts";
import { useState } from "react";
import { useRequestActions } from "@/hooks/useRequestActions";
import { confirmValues, toConfirmBody, type ConfirmErrors, type ConfirmValues } from "@/lib/reservations/confirm";

// BRIEF-129 P-3: the confirm request form. Messages show from the first submit on and follow each edit (as W4).
export function useConfirmRequest(row: Reservation, perHead: string | null, onFinished: () => void) {
  const [values, setValues] = useState<ConfirmValues>(() => confirmValues(row, perHead));
  const [tried, setTried] = useState(false);
  const requests = useRequestActions(onFinished);
  const checked = toConfirmBody(row, values);
  const errors: ConfirmErrors = tried && "errors" in checked ? checked.errors : {};

  return {
    values,
    errors,
    requests,
    update: (patch: Partial<ConfirmValues>) => setValues((current) => ({ ...current, ...patch })),
    submit: () => {
      if (requests.busy || requests.taken) return;
      setTried(true);
      if ("body" in checked) requests.confirm(row, checked.body);
    },
    decline: () => {
      if (!requests.busy && !requests.taken) requests.decline(row);
    },
  };
}

export type ConfirmRequestState = ReturnType<typeof useConfirmRequest>;
