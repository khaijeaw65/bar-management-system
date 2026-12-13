"use client";

import type { RecordReservationPayment, Reservation, ReservationPaymentKind } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { paymentQr, paymentRecord, paymentSlip, RESERVATIONS_KEY } from "@/lib/api/reservations";
import { resizeSlipImage } from "@/lib/payment/resize-slip-image";
import { SLIP_COPY } from "@/lib/payment/slip-copy";
import { doneToast, paymentFailure, qrRefusal, recordBody, slipRefusal, type Money, type RecordForm } from "@/lib/reservations/payment";

export type PaymentTab = "qr" | "slip" | "record";

type Write = { via: "slip"; body: { image: string } } | { via: "record"; body: RecordReservationPayment };

interface SlipState {
  /** base64 JPEG from resizeSlipImage; null until chosen, and cleared by a refusal. */
  image: string | null;
  refusal: string | null;
  /** P-6: once a slip was refused in this sheet, a by-hand record needs a note. */
  refusedOnce: boolean;
}

export const qrKey = (id: string, kind: ReservationPaymentKind) => [...RESERVATIONS_KEY, "qr", id, kind] as const;

/**
 * P-9: refetch the list, but not the QR queries that live under the same key — the open sheet would POST again.
 * The QR is amount-locked, so a cached one stays valid while the money is pending.
 */
export function useRefreshBookings() {
  const client = useQueryClient();
  return () => void client.invalidateQueries({ queryKey: RESERVATIONS_KEY, predicate: (query) => query.queryKey[1] !== "qr" });
}

// BRIEF-136 P-3 – P-6, P-9: the deposit / fee sheet — the QR once, a slip check or a by-hand record, one write at a time.
export function usePaymentSheet(row: Reservation, kind: ReservationPaymentKind, money: Money, onClose: () => void) {
  const refresh = useRefreshBookings();
  const [tab, setTab] = useState<PaymentTab>("qr");
  const [slip, setSlip] = useState<SlipState>({ image: null, refusal: null, refusedOnce: false });
  const [record, setRecord] = useState<RecordForm & { error: string | null }>({ method: "promptpay", note: "", error: null });
  const [alert, setAlert] = useState<string | null>(null);
  // P-4: once per open sheet (deduped under StrictMode), never on a tab switch. Money changed elsewhere → P-9 once,
  // here where the request fails, rather than in an effect that StrictMode would run twice.
  const qr = useQuery({
    queryKey: qrKey(row.id, kind),
    queryFn: () =>
      paymentQr(row.id, kind).catch((error: unknown) => {
        const failure = paymentFailure(error, kind);
        if (qrRefusal(error) === null && failure.kind === "changed") {
          toast.danger(failure.toast);
          refresh();
          onClose();
        }
        throw error;
      }),
    staleTime: Infinity,
    retry: false,
  });

  const write = useMutation({
    mutationFn: (request: Write) =>
      request.via === "slip" ? paymentSlip(row.id, kind, request.body) : paymentRecord(row.id, kind, request.body),
    onSuccess: () => {
      toast.success(doneToast(row, kind, money, "collect"));
      refresh();
      onClose();
    },
    onError: (error, request) => {
      const refusal = request.via === "slip" ? slipRefusal(error) : null;
      if (refusal !== null) return setSlip({ image: null, refusal, refusedOnce: true });
      const failure = paymentFailure(error, kind);
      if (failure.kind === "denied") return;
      if (failure.kind === "alert") return setAlert(failure.title);
      toast.danger(failure.toast);
      refresh();
      onClose();
    },
  });

  // Stable, so the slip tab's paste listener subscribes once. A file that is not a readable image reads as SLIP_INVALID.
  const pick = useCallback((file: Blob) => {
    resizeSlipImage(file).then(
      (image) => setSlip((current) => ({ ...current, image, refusal: null })),
      () => setSlip((current) => ({ ...current, image: null, refusal: SLIP_COPY.SLIP_INVALID })),
    );
  }, []);

  return {
    tab,
    qr,
    slip,
    record,
    alert,
    busy: write.isPending,
    checking: write.isPending && write.variables?.via === "slip",
    choose: (next: PaymentTab) => {
      setTab(next);
      setAlert(null);
    },
    pick,
    editRecord: (patch: Partial<RecordForm>) => setRecord((current) => ({ ...current, ...patch, error: null })),
    checkSlip: () => {
      if (write.isPending || slip.image === null) return;
      setAlert(null);
      write.mutate({ via: "slip", body: { image: slip.image } });
    },
    submitRecord: () => {
      if (write.isPending) return;
      const checked = recordBody(record, slip.refusedOnce);
      if ("error" in checked) return setRecord((current) => ({ ...current, error: checked.error }));
      setAlert(null);
      write.mutate({ via: "record", body: checked.body });
    },
  };
}

export type PaymentSheetState = ReturnType<typeof usePaymentSheet>;
