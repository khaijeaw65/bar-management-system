"use client";

import type { Reservation, ReservationPaymentKind } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useRefreshBookings } from "@/hooks/usePaymentSheet";
import { paymentForfeit, paymentRefund } from "@/lib/api/reservations";
import { doneToast, paymentFailure, resolveRequest, type Money, type ResolveForm } from "@/lib/reservations/payment";

type Resolve = Exclude<ReturnType<typeof resolveRequest>, { error: string }>;

// BRIEF-136 P-8, P-9: refund (method + required note) or forfeit a cancelled booking's paid deposit / fee.
export function useResolvePayment(row: Reservation, kind: ReservationPaymentKind, money: Money, onClose: () => void) {
  const refresh = useRefreshBookings();
  const [form, setForm] = useState<ResolveForm & { error: string | null }>({
    choice: "refund",
    reason: "ลูกค้ายกเลิก",
    method: "transfer",
    note: "",
    error: null,
  });
  const [alert, setAlert] = useState<string | null>(null);

  const resolve = useMutation({
    mutationFn: (request: Resolve) =>
      request.action === "refund" ? paymentRefund(row.id, kind, request.body) : paymentForfeit(row.id, kind, request.body),
    onSuccess: (_view, request) => {
      toast.success(doneToast(row, kind, money, request.action));
      refresh();
      onClose();
    },
    onError: (error) => {
      const failure = paymentFailure(error, kind);
      if (failure.kind === "denied") return;
      if (failure.kind === "alert") return setAlert(failure.title);
      toast.danger(failure.toast);
      refresh();
      onClose();
    },
  });

  return {
    form,
    alert,
    busy: resolve.isPending,
    edit: (patch: Partial<ResolveForm>) => setForm((current) => ({ ...current, ...patch, error: null })),
    submit: () => {
      if (resolve.isPending) return;
      const checked = resolveRequest(form);
      if ("error" in checked) return setForm((current) => ({ ...current, error: checked.error }));
      setAlert(null);
      resolve.mutate(checked);
    },
  };
}

export type ResolveState = ReturnType<typeof useResolvePayment>;
