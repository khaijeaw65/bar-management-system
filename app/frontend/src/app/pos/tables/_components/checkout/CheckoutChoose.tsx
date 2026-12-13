"use client";

import { Button } from "@heroui/react";
import type { PaymentMethod, VisitDetail } from "@bar/contracts";
import { CashPanel } from "./CashPanel";
import { CheckoutNotice } from "./CheckoutNotice";
import { CheckoutSummary } from "./CheckoutSummary";
import { depositLine, type DepositView } from "./deposit";
import { MethodCards } from "./MethodCards";
import { cashShort } from "./payment";
import type { CheckoutFault } from "./useCheckout";

export function CheckoutChoose({
  visit,
  deposit,
  method,
  received,
  fault,
  pending,
  onMethod,
  onReceived,
  onSubmit,
  onClose,
}: Readonly<{
  visit: VisitDetail;
  deposit: DepositView | null;
  method: PaymentMethod;
  received: string;
  fault: CheckoutFault;
  pending: boolean;
  onMethod: (method: PaymentMethod) => void;
  onReceived: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}>) {
  // P-4: cash and its change are measured against what staff still collect after the deposit.
  const due = deposit ? deposit.rest : visit.bill.remaining;
  const blocked = method === "cash" && cashShort(received, due);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-heading">ชำระเงิน — {visit.seatLabel}</h2>
        {deposit ? <p className="text-small text-text-muted">{depositLine(deposit)}</p> : null}
      </div>
      <CheckoutSummary visit={visit} deposit={deposit} />
      <div className="flex flex-col gap-2">
        {deposit ? <p className="text-label text-text-muted">ชำระส่วนที่เหลือด้วย</p> : null}
        <MethodCards method={method} onChange={onMethod} />
      </div>
      {method === "cash" ? <CashPanel remaining={due} received={received} onChange={onReceived} /> : null}
      <CheckoutNotice fault={fault} />
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onPress={onClose}>ยกเลิก</Button>
        <Button className="flex-1" size="lg" isDisabled={blocked} isPending={pending} onPress={onSubmit}>
          {method === "cash" ? "รับเงินสด" : "สร้าง QR"}
        </Button>
      </div>
    </div>
  );
}
