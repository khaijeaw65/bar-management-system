"use client";

import type { ReservationPaymentKind } from "@bar/contracts";
import { Skeleton } from "@heroui/react";
import { PromptPayQr } from "@/components/payment/PromptPayQr";
import type { PaymentSheetState } from "@/hooks/usePaymentSheet";
import { qrRefusal, type Money } from "@/lib/reservations/payment";
import { formatTHB } from "@/lib/utils/format";
import { PaymentAlert } from "./PaymentAlert";
import { QrShare } from "./QrShare";

interface QrTabProps {
  qr: PaymentSheetState["qr"];
  kind: ReservationPaymentKind;
  money: Money;
}

// bk deposit QR (P-4): the shared PromptPay QR, the locked amount, copy / share for the chat; AC 3 refusals in place.
export function QrTab({ qr, kind, money }: Readonly<QrTabProps>) {
  if (qr.isPending) return <Skeleton aria-label="กำลังสร้าง QR" className="size-64 rounded-card" />;
  if (qr.isError) {
    const refusal = qrRefusal(qr.error);
    return refusal ? <PaymentAlert title={refusal.title} body={refusal.body} /> : null;
  }
  return (
    <div className="flex flex-wrap items-start gap-4">
      <PromptPayQr payload={qr.data.qrPayload} />
      <div className="flex min-w-48 flex-1 flex-col gap-2">
        <b className="text-subhead tabular-nums">{`${formatTHB(money.amount)} (ล็อกยอด)`}</b>
        <span className="text-small text-text-muted">ส่งรูป QR ให้ลูกค้าทางแชท แล้วรอสลิป</span>
        <QrShare payload={qr.data.qrPayload} kind={kind} />
      </div>
    </div>
  );
}
