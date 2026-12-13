"use client";

import type { Reservation } from "@bar/contracts";
import { useState } from "react";
import { generateUuid } from "@/lib/utils/uuid";
import { editBookingValues, newBookingValues, toBody, type BookingErrors, type BookingValues } from "@/lib/reservations/form";
import { useSaveBooking } from "@/hooks/useSaveBooking";

// One dialog open = its own values and one Idempotency-Key, reused on a retry (P-4).
export function useBookingEditor(editing: Reservation | null, now: number, onClose: () => void, onDone?: () => void) {
  const [values, setValues] = useState<BookingValues>(() => (editing ? editBookingValues(editing) : newBookingValues(now)));
  const [attempt, setAttempt] = useState<{ tried: boolean; failure: { error: unknown } | null; key: string }>(() => ({
    tried: false,
    failure: null,
    key: generateUuid(),
  }));
  const mutation = useSaveBooking(onClose, (error) => setAttempt((current) => ({ ...current, failure: { error } })), onDone);
  const update = (patch: Partial<BookingValues>) => setValues((current) => ({ ...current, ...patch }));

  const checked = toBody(values);
  const errors: BookingErrors = attempt.tried && "errors" in checked ? checked.errors : {};

  const submit = () => {
    if (mutation.isPending) return;
    setAttempt((current) => ({ ...current, tried: true, failure: null }));
    if ("body" in checked) mutation.mutate({ id: editing ? editing.id : null, body: checked.body, idempotencyKey: attempt.key });
  };

  return { values, update, errors, failure: attempt.failure, busy: mutation.isPending, submit };
}

export type BookingEditorState = ReturnType<typeof useBookingEditor>;
