"use client";

import type { CreateTicketHold, PublicTicketSale, TicketHold } from "@bar/contracts";
import { useMutation } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type RefObject } from "react";
import type { TurnstileHandle, TurnstileStatus } from "@/components/turnstile/TurnstileWidget";
import { ApiError } from "@/lib/api/errors";
import { createTicketHold } from "@/lib/api/public";
import { generateUuid } from "@/lib/utils/uuid";
import { buySummary, checkBuy, EMPTY_BUY, type BuyErrors, type BuyValues } from "../_lib/buy-check";
import { buyRefusal, seatCap, type RefusalNotice } from "../_lib/ticket-refusal";

interface Attempt {
  body: CreateTicketHold;
  key: string;
}

/** The key of a send whose answer never arrived, and what it asked for (P-2). */
interface Lost {
  key: string;
  signature: string;
}

const signatureOf = (body: CreateTicketHold) => JSON.stringify([body.buyerName, body.buyerPhone, body.qty]);

/** One Idempotency-Key per submit, sent again only when the same request is retried after no answer. */
function useHoldMutation(eventId: string) {
  const lost = useRef<Lost | null>(null);
  const mutation = useMutation({ mutationFn: ({ body, key }: Attempt) => createTicketHold(eventId, body, key) });
  const send = (body: CreateTicketHold, onHeld: (hold: TicketHold) => void, onRefused: (error: unknown) => void) => {
    const signature = signatureOf(body);
    const key = lost.current?.signature === signature ? lost.current.key : generateUuid();
    mutation.mutate(
      { body, key },
      {
        onSuccess: (hold) => {
          lost.current = null;
          onHeld(hold);
        },
        onError: (error) => {
          lost.current = error instanceof ApiError && error.code === "NETWORK_ERROR" ? { key, signature } : null;
          onRefused(error);
        },
      },
    );
  };
  return { mutation, send };
}

interface Guard {
  token: string | null;
  widget: TurnstileStatus;
}

interface BuyTicketOptions {
  eventId: string;
  sale: PublicTicketSale;
  widget: RefObject<TurnstileHandle | null>;
  onHeld: (hold: TicketHold) => void;
}

/** P-2 / P-4: the buy form. Name and phone stay in memory; every refused send resets the single-use bot check. */
export function useBuyTicket({ eventId, sale, widget, onHeld }: BuyTicketOptions) {
  const [values, setValues] = useState<BuyValues>(EMPTY_BUY);
  const [errors, setErrors] = useState<BuyErrors>({});
  const [guard, setGuard] = useState<Guard>({ token: null, widget: "loading" });
  const { mutation, send } = useHoldMutation(eventId);
  const cap = seatCap(mutation.error);
  const maxQty = Math.max(1, Math.min(sale.maxPerOrder, sale.available, cap?.seats ?? sale.maxPerOrder));
  const qty = Math.min(values.qty, maxQty);
  const blocked = cap?.reason === "per_phone" && cap.seats === 0;

  const change = (patch: Partial<BuyValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors((current) => withoutFields(current, Object.keys(patch)));
    // A per-phone cap belongs to the number that was sent.
    if (patch.phone !== undefined && cap?.reason === "per_phone") mutation.reset();
  };

  const refused = (error: unknown) => {
    setGuard((current) => ({ ...current, token: null }));
    widget.current?.reset();
    const limit = seatCap(error);
    if (limit) setValues((current) => ({ ...current, qty: Math.max(1, Math.min(current.qty, limit.seats)) }));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending || blocked) return;
    const check = checkBuy({ ...values, qty }, guard.token);
    setErrors(check.errors ?? {});
    if (check.body) send(check.body, onHeld, refused);
  };

  const summary = buySummary(errors);
  // `variables` is what the refused send asked for; the stepper may already show the cap.
  const refusal: RefusalNotice | null =
    mutation.error && mutation.variables
      ? buyRefusal(mutation.error, { askedQty: mutation.variables.body.qty, maxPerPhone: sale.maxPerPhone })
      : null;

  return {
    values: { ...values, qty },
    errors,
    maxQty,
    cap,
    blocked,
    notice: summary ? ({ status: "danger", ...summary } as const) : refusal,
    isSending: mutation.isPending,
    canSend: guard.widget !== "unavailable",
    change,
    submit,
    clearRefusal: mutation.reset,
    onToken: (token: string | null) => {
      setGuard((current) => ({ ...current, token }));
      if (token !== null) setErrors((current) => withoutFields(current, ["token"]));
    },
    onWidgetStatus: (status: TurnstileStatus) => setGuard((current) => ({ ...current, widget: status })),
  };
}

export type BuyTicket = ReturnType<typeof useBuyTicket>;

function withoutFields(errors: BuyErrors, fields: string[]): BuyErrors {
  return Object.fromEntries(Object.entries(errors).filter(([field]) => !fields.includes(field)));
}
