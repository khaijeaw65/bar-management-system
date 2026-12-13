"use client";

import { Button } from "@heroui/react";
import type { VisitDetail } from "@bar/contracts";
import { CashPanel } from "./CashPanel";
import { CheckoutNotice } from "./CheckoutNotice";
import { CheckoutSummary } from "./CheckoutSummary";
import type { ChoosePhase } from "./checkout-phase";
import { depositLine, hasChange, type DepositView } from "./deposit";
import { MethodCards } from "./MethodCards";
import { cashShort } from "./payment";
import { RefundPanel } from "./RefundPanel";
import type { CheckoutController } from "./useCheckout";

interface ChooseProps {
  visit: VisitDetail;
  deposit: DepositView | null;
  phase: ChoosePhase;
  checkout: CheckoutController;
  onClose: () => void;
}

export function CheckoutChoose({ visit, deposit, phase, checkout, onClose }: Readonly<ChooseProps>) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-heading">ชำระเงิน — {visit.seatLabel}</h2>
        {deposit ? <p className="text-small text-text-muted">{depositLine(deposit)}</p> : null}
      </div>
      <CheckoutSummary visit={visit} deposit={deposit} />
      {deposit?.covers ? <CoveredBody deposit={deposit} phase={phase} checkout={checkout} /> : <PayBody visit={visit} deposit={deposit} phase={phase} checkout={checkout} />}
      <CheckoutNotice fault={checkout.fault} />
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onPress={onClose}>ยกเลิก</Button>
        <Button className="flex-1" size="lg" isDisabled={blocked(visit, deposit, phase)} isPending={checkout.pending} onPress={checkout.submit}>
          {submitLabel(deposit, phase)}
        </Button>
      </div>
    </div>
  );
}

/** Deposit < what is left, or no deposit: today's method cards; cash is measured against what staff collect (P-4). */
function PayBody({ visit, deposit, phase, checkout }: Readonly<Omit<ChooseProps, "onClose">>) {
  return (
    <>
      <div className="flex flex-col gap-2">
        {deposit ? <p className="text-label text-text-muted">ชำระส่วนที่เหลือด้วย</p> : null}
        <MethodCards method={phase.method} onChange={checkout.setMethod} />
      </div>
      {phase.method === "cash" ? <CashPanel remaining={due(visit, deposit)} received={phase.received} onChange={checkout.setReceived} /> : null}
    </>
  );
}

/** Deposit ≥ what is left: no method cards; a larger deposit records how the change goes back (P-4, P-5). */
function CoveredBody({ deposit, phase, checkout }: Readonly<Omit<ChooseProps, "onClose" | "visit"> & { deposit: DepositView }>) {
  if (!hasChange(deposit)) return null;
  return (
    <RefundPanel
      change={deposit.change}
      refund={phase.refund}
      error={phase.refundError}
      onMethod={checkout.setRefundMethod}
      onNote={checkout.setRefundNote}
    />
  );
}

function due(visit: VisitDetail, deposit: DepositView | null): string {
  return deposit ? deposit.rest : visit.bill.remaining;
}

function blocked(visit: VisitDetail, deposit: DepositView | null, phase: ChoosePhase): boolean {
  return !deposit?.covers && phase.method === "cash" && cashShort(phase.received, due(visit, deposit));
}

function submitLabel(deposit: DepositView | null, phase: ChoosePhase): string {
  if (deposit?.covers) return hasChange(deposit) ? "ปิดบิล + บันทึกการคืน" : "ปิดบิล (หักมัดจำ)";
  return phase.method === "cash" ? "รับเงินสด" : "สร้าง QR";
}
