"use client";

import { toast } from "@heroui/react";
import type { CreatePayment, ManualConfirmReason, Payment, PaymentAttempt, PaymentMethod } from "@bar/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useReducer, useRef, useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { cancelPayment, createPayment, getPayment, markPaymentPaid } from "@/lib/api/payments";
import { getVisit } from "@/lib/api/visits";
import { generateUuid } from "@/lib/utils/uuid";
import { bootPhase, checkoutPhase } from "./checkout-phase";
import {
  actingPart,
  closedToast,
  depositRefusals,
  depositView,
  emptyRefund,
  hasChange,
  paymentBody,
  refundNoteError,
  type DepositRefusal,
  type RefundForm,
  type RefundMethod,
} from "./deposit";
import { cashShort, pendingPayment, readAttempt } from "./payment";
import { usePaymentStatus } from "./usePaymentStatus";

export type CheckoutFault = "promptpay" | "network" | "failed" | DepositRefusal | { invalid: string } | null;

const isDepositRefusal = (code: string): code is DepositRefusal => code in depositRefusals;

function faultOf(error: unknown): CheckoutFault {
  if (!(error instanceof ApiError) || error.status === 0 || error.code === "NETWORK_ERROR") return "network";
  if (error.code === "PROMPTPAY_NOT_SET") return "promptpay";
  // P-6: a stale deposit or a bill that moved — the screen reloads the bill and says why.
  if (isDepositRefusal(error.code)) return error.code;
  if (error.code === "VALIDATION_ERROR") return { invalid: error.message };
  return "failed";
}

function samePayment(left: Payment, right: Payment): boolean {
  return left.status === right.status && left.statusReason === right.statusReason && left.confirmedVia === right.confirmedVia;
}

export function useCheckout(visitId: string, onDone: () => void) {
  const client = useQueryClient();
  const visit = useQuery({ queryKey: ["visits", visitId], queryFn: () => getVisit(visitId), retry: false });
  const [phase, dispatch] = useReducer(checkoutPhase, bootPhase);
  const deposit = visit.data ? depositView(visit.data) : null;
  const [fault, setFault] = useState<CheckoutFault>(null);
  const keyRef = useRef<string | null>(null);
  const busy = useRef(false);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (phase.name !== "boot" || !visit.data) return;
    const pending = pendingPayment(visit.data);
    if (!pending) {
      dispatch({ type: "start" });
      return;
    }
    client.setQueryData(["payments", pending.id], pending);
    dispatch({ type: "resume", payment: pending });
  }, [client, phase.name, visit.data]);

  const watched = phase.name === "pending" || phase.name === "manual" || phase.name === "expired" ? phase.payment.id : null;
  const live = usePaymentStatus(watched);
  const paidId = phase.name === "paid" ? phase.payment.id : null;

  useEffect(() => {
    const payment = live.payment;
    if (!payment || (phase.name !== "pending" && phase.name !== "manual" && phase.name !== "expired")) return;
    if (samePayment(phase.payment, payment)) return;
    dispatch({ type: "sync", payment });
  }, [live.payment, phase]);

  useEffect(() => {
    if (!paidId) return;
    void client.invalidateQueries({ queryKey: ["visits", visitId] });
    void client.invalidateQueries({ queryKey: ["tables"] });
  }, [client, paidId, visitId]);

  function refresh() {
    return Promise.all([
      client.invalidateQueries({ queryKey: ["visits", visitId] }),
      client.invalidateQueries({ queryKey: ["tables"] }),
    ]);
  }

  function keyForAttempt(): string {
    keyRef.current ??= generateUuid();
    return keyRef.current;
  }

  function showConflict(error: unknown): boolean {
    if (!(error instanceof ApiError)) return false;
    if (error.code === "PAYMENT_IN_FLIGHT") {
      const attempt = readAttempt(error.data);
      const part = attempt ? actingPart(attempt) : null;
      if (part?.status !== "pending") return false;
      client.setQueryData(["payments", part.id], part);
      setFault(null);
      dispatch({ type: "pending", payment: part });
      return true;
    }
    if (error.code === "NOTHING_TO_PAY") {
      void refresh().then(() => onDoneRef.current());
      return true;
    }
    return false;
  }

  const create = useMutation({
    mutationFn: (input: { body: CreatePayment; key: string; closing: string | null }) => createPayment(visitId, input.body, input.key),
    onSuccess: (attempt: PaymentAttempt, input) => {
      const part = actingPart(attempt);
      keyRef.current = null;
      if (!part) {
        setFault("failed");
        dispatch({ type: "to-choose" });
        return;
      }
      client.setQueryData(["payments", part.id], part);
      setFault(null);
      if (part.status === "completed") {
        // P-7: a bill the deposit covered closes here, so say what happened to the deposit.
        if (input.closing) toast.success(input.closing);
        void refresh().then(() => onDoneRef.current());
        return;
      }
      // P-3 resume: the drawer keeps the cached visit, so a reopened checkout must see this attempt.
      void refresh();
      dispatch({ type: "pending", payment: part });
    },
    onError: (error) => {
      // P-7: the key only retries the identical body after a network fault; any server answer ends it.
      const fault = faultOf(error);
      if (fault !== "network") keyRef.current = null;
      if (showConflict(error)) return;
      if (typeof fault === "string" && isDepositRefusal(fault)) void refresh();
      setFault(fault);
      dispatch({ type: "to-choose" });
    },
  });

  const cancel = useMutation({
    mutationFn: (paymentId: string) => cancelPayment(paymentId),
    onSuccess: (payment: Payment) => {
      keyRef.current = null;
      void refresh();
      dispatch({ type: "sync", payment });
    },
    onError: (error, paymentId) => {
      if (error instanceof ApiError && error.status === 409) {
        void getPayment(paymentId).then((payment) => dispatch({ type: "sync", payment }));
        return;
      }
      setFault("failed");
    },
  });

  const mark = useMutation({
    mutationFn: (input: { paymentId: string; reason: ManualConfirmReason; note: string }) =>
      markPaymentPaid(input.paymentId, {
        via: "manual",
        reason: input.reason,
        ...(input.note.trim() ? { note: input.note.trim() } : {}),
      }),
    onSuccess: (payment: Payment) => {
      toast.success("ยืนยันด้วยตนเอง · บันทึกให้เจ้าของตรวจสอบแล้ว");
      client.setQueryData(["payments", payment.id], payment);
      dispatch({ type: "paid", payment });
    },
    onError: (error, input) => {
      if (error instanceof ApiError && error.status === 409) {
        void getPayment(input.paymentId).then((payment) => dispatch({ type: "sync", payment }));
        return;
      }
      setFault("failed");
    },
  });

  function runCreate(method: PaymentMethod, key: string, refund: RefundForm = emptyRefund) {
    busy.current = true;
    const body = paymentBody(deposit, method, refund);
    const closing = deposit?.covers ? closedToast(deposit) : null;
    create.mutate({ body, key, closing }, { onSettled: () => { busy.current = false; } });
  }

  function submit() {
    if (phase.name !== "choose" || busy.current || !visit.data) return;
    if (deposit?.covers) {
      const error = hasChange(deposit) ? refundNoteError(phase.refund.note) : null;
      if (error) {
        dispatch({ type: "refund-error", error });
        return;
      }
    } else if (phase.method === "cash" && cashShort(phase.received, deposit ? deposit.rest : visit.data.bill.remaining)) return;
    setFault(null);
    runCreate(phase.method, keyForAttempt(), phase.refund);
  }

  /** P-7: a changed refund is a changed body, which an old key would turn into IDEMPOTENCY_KEY_REUSED. */
  function editRefund(action: { type: "refund-method"; method: RefundMethod } | { type: "refund-note"; note: string }) {
    if (phase.name !== "choose") return;
    keyRef.current = null;
    dispatch(action);
  }

  function newQr() {
    if (busy.current) return;
    const key = generateUuid();
    keyRef.current = key;
    setFault(null);
    runCreate("promptpay", key);
  }

  function confirmManual() {
    if (phase.name !== "manual" || phase.reason === "" || busy.current) return;
    mark.mutate({ paymentId: phase.payment.id, reason: phase.reason, note: phase.note });
  }

  return {
    visit: visit.data,
    deposit,
    phase,
    fault,
    socketDown: live.socketDown,
    pending: create.isPending || cancel.isPending || mark.isPending,
    setMethod: (method: PaymentMethod) => {
      if (phase.name !== "choose" || phase.method === method) return;
      keyRef.current = null;
      // P-6: a refusal Alert stays until the next submit.
      setFault((current) => (typeof current === "string" && isDepositRefusal(current) ? current : null));
      dispatch({ type: "method", method });
    },
    setReceived: (value: string) => dispatch({ type: "received", value }),
    setRefundMethod: (method: RefundMethod) => editRefund({ type: "refund-method", method }),
    setRefundNote: (note: string) => editRefund({ type: "refund-note", note }),
    submit,
    newQr,
    cancelQr: () => {
      if (phase.name === "pending") cancel.mutate(phase.payment.id);
    },
    openManual: () => dispatch({ type: "manual" }),
    back: () => dispatch({ type: "back" }),
    setReason: (reason: ManualConfirmReason) => dispatch({ type: "reason", reason }),
    setNote: (note: string) => dispatch({ type: "note", note }),
    confirmManual,
    slipPaid: (payment: Payment) => {
      client.setQueryData(["payments", payment.id], payment);
      dispatch({ type: "paid", payment });
    },
  };
}

export type CheckoutController = ReturnType<typeof useCheckout>;
