"use client";

import type { PublicVenue } from "@bar/contracts";
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent, type RefObject } from "react";
import type { TurnstileHandle, TurnstileStatus } from "@/components/turnstile/TurnstileWidget";
import { ApiError } from "@/lib/api/errors";
import { sendReservationRequest } from "@/lib/api/public";
import { bangkokMoment, lastDayOfMonth } from "../_lib/bangkok";
import { horizonMonth } from "../_lib/calendar";
import { refusalCopy } from "../_lib/refusal";
import {
  checkRequest,
  checkSummary,
  newRequestValues,
  sentSummary,
  toRequestBody,
  type RequestErrors,
  type RequestScope,
  type RequestValues,
} from "../_lib/request-form";

interface Guard {
  token: string | null;
  widget: TurnstileStatus;
  botFailures: number;
}

/**
 * P-5 / P-7 / P-11: one request form. Values stay in memory only (never the URL or storage); a refused send keeps
 * every field and resets the bot check, since a Turnstile token works once.
 */
export function useRequestForm(scope: RequestScope, venue: PublicVenue, widget: RefObject<TurnstileHandle | null>) {
  const [today] = useState(() => bangkokMoment(new Date()).date);
  const [values, setValues] = useState<RequestValues>(() => newRequestValues(scope, today));
  const [errors, setErrors] = useState<RequestErrors>({});
  const [guard, setGuard] = useState<Guard>({ token: null, widget: "loading", botFailures: 0 });
  const [sent, setSent] = useState<string | null>(null);
  const mutation = useMutation({ mutationFn: sendReservationRequest });
  const lastMonth = horizonMonth(today, venue.bookingHorizonMonths);

  const change = (patch: Partial<RequestValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors((current) => withoutFields(current, Object.keys(patch)));
    // A refusal about the picked date no longer applies once the guest picks another one.
    if ("date" in patch && isDateRefusal(mutation.error)) mutation.reset();
  };

  const failed = (error: unknown) => {
    const bot = error instanceof ApiError && error.code === "BOT_CHECK_FAILED";
    setGuard((current) => ({ ...current, token: null, botFailures: bot ? current.botFailures + 1 : 0 }));
    widget.current?.reset();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;
    const found = checkRequest(values, { scope, today, lastDay: lastDayOfMonth(lastMonth), hasToken: guard.token !== null });
    setErrors(found);
    if (guard.token === null || Object.keys(found).length > 0) return;
    mutation.mutate(toRequestBody(values, scope, guard.token), {
      onSuccess: (_receipt, body) => {
        setSent(sentSummary(body));
        mutation.reset();
      },
      onError: failed,
    });
  };

  const refusal = mutation.error
    ? refusalCopy(mutation.error, {
        date: values.date,
        horizonMonth: lastMonth,
        lineOaUrl: venue.lineOaUrl,
        phone: venue.phone,
        botFailures: guard.botFailures,
      })
    : null;

  return {
    today,
    values,
    errors: refusal?.dateError && !errors.date ? { ...errors, date: refusal.dateError } : errors,
    summary: checkSummary(errors),
    refusal,
    sent,
    isSending: mutation.isPending,
    canSend: guard.widget !== "unavailable",
    change,
    submit,
    onToken: (token: string | null) => {
      setGuard((current) => ({ ...current, token }));
      if (token !== null) setErrors((current) => withoutFields(current, ["token"]));
    },
    onWidgetStatus: (status: TurnstileStatus) => setGuard((current) => ({ ...current, widget: status })),
  };
}

export type RequestForm = ReturnType<typeof useRequestForm>;

function isDateRefusal(error: unknown): boolean {
  return error instanceof ApiError && (error.code === "RESERVATION_CONFLICT" || error.code === "RESERVATION_NOT_OPEN");
}

function withoutFields(errors: RequestErrors, fields: string[]): RequestErrors {
  return Object.fromEntries(Object.entries(errors).filter(([field]) => !fields.includes(field)));
}
