import type { Payment, PaymentAttempt, VisitDetail } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { visitDetail } from "../session.fixture";
import {
  actingPart,
  closedToast,
  depositLine,
  depositView,
  emptyRefund,
  paymentBody,
  refundNoteError,
  type DepositView,
} from "./deposit";
import { pendingPayment } from "./payment";

const DEPOSIT = "e7000000-0000-4000-8000-000000000001";
const ATTEMPT = "a7000000-0000-4000-8000-000000000001";

function withDeposit(amount: string, status: "paid" | "applied" = "paid", remaining = "1240.00"): VisitDetail {
  return visitDetail({
    bill: { total: "1240.00", paid: "0.00", remaining, locked: false },
    deposit: { reservationPaymentId: DEPOSIT, amount, status },
  });
}

function part(partNo: number, partCount: number, status: Payment["status"], amount: string): Payment {
  return {
    id: `b7000000-0000-4000-8000-00000000000${partNo}`,
    attemptId: ATTEMPT,
    visitId: visitDetail().id,
    partNo,
    partCount,
    amount,
    method: "promptpay",
    status,
    confirmedVia: null,
    slipTransRef: null,
    slipAmount: null,
    statusReason: null,
    statusNote: null,
    qrPayload: null,
    expiresAt: null,
    paidAt: null,
    createdBy: null,
    updatedBy: null,
    createdAt: "2026-12-13T12:00:00.000Z",
  };
}

const attempt = (parts: Payment[]): PaymentAttempt => ({ attemptId: ATTEMPT, visitId: visitDetail().id, mode: "merge", total: "1240.00", parts });

function view(visit: VisitDetail): DepositView {
  const found = depositView(visit);
  if (!found) throw new Error("expected a deposit view");
  return found;
}

describe("depositView (P-2)", () => {
  it("is null without a deposit, for an applied one and for ฿0.00", () => {
    expect(depositView(visitDetail())).toBeNull();
    expect(depositView(withDeposit("600.00", "applied"))).toBeNull();
    expect(depositView(withDeposit("0.00"))).toBeNull();
  });

  it("deposit < left → the rest to collect", () => {
    expect(depositView(withDeposit("600.00"))).toEqual({ reservationPaymentId: DEPOSIT, amount: "600.00", rest: "640.00", change: "0.00", covers: false });
    expect(depositLine(view(withDeposit("600.00")))).toBe("มัดจำหักจากบิลนี้");
  });

  it("deposit = left → covers with nothing back", () => {
    expect(depositView(withDeposit("1240.00"))).toMatchObject({ rest: "0.00", change: "0.00", covers: true });
    expect(depositLine(view(withDeposit("1240.00")))).toBe("มัดจำหักจากบิลนี้");
  });

  it("deposit > left → the change back to the guest, measured against what is left", () => {
    expect(depositView(withDeposit("1360.00"))).toMatchObject({ rest: "0.00", change: "120.00", covers: true });
    expect(depositView(withDeposit("1360.00", "paid", "1260.00"))).toMatchObject({ change: "100.00" });
    expect(depositLine(view(withDeposit("1360.00")))).toBe("บิลต่ำกว่ามัดจำ → คืนส่วนที่เหลือ");
  });
});

describe("actingPart and pendingPayment (P-3)", () => {
  it("acts on part 2 of a held pair and part 1 of a single attempt", () => {
    expect(actingPart(attempt([part(1, 2, "pending", "600.00"), part(2, 2, "pending", "640.00")]))?.amount).toBe("640.00");
    expect(actingPart(attempt([part(1, 1, "pending", "1240.00")]))?.amount).toBe("1240.00");
  });

  it("resumes on part 2 of a pending pair, never the held part", () => {
    const visit = visitDetail({ payments: [attempt([part(1, 2, "pending", "600.00"), part(2, 2, "pending", "640.00")])] });
    expect(pendingPayment(visit)?.partNo).toBe(2);
  });

  it("finds nothing pending once part 2 is settled, even if the held part looks pending", () => {
    const visit = visitDetail({ payments: [attempt([part(1, 2, "pending", "600.00"), part(2, 2, "cancelled", "640.00")])] });
    expect(pendingPayment(visit)).toBeNull();
  });

  it("keeps today's single-part resume", () => {
    const visit = visitDetail({ payments: [attempt([part(1, 1, "pending", "1240.00")])] });
    expect(pendingPayment(visit)?.amount).toBe("1240.00");
  });
});

describe("refundNoteError (P-5)", () => {
  it("refuses a blank note and one over 500 after trimming", () => {
    expect(refundNoteError("   ")).toBe("ระบุวิธีคืนเงินและหมายเหตุ");
    expect(refundNoteError("x".repeat(501))).toBe("หมายเหตุยาวเกิน 500 ตัวอักษร");
    expect(refundNoteError(` ${"x".repeat(500)} `)).toBeNull();
    expect(refundNoteError("โอนคืน KBank x1234")).toBeNull();
  });
});

describe("paymentBody (P-1)", () => {
  it("no deposit → today's body", () => {
    expect(paymentBody(null, "promptpay", emptyRefund)).toEqual({ method: "promptpay", mode: "merge" });
  });

  it("deposit < left → the chosen method with the deposit id", () => {
    expect(paymentBody(view(withDeposit("600.00")), "cash", emptyRefund)).toEqual({ method: "cash", mode: "merge", reservationPaymentId: DEPOSIT });
  });

  it("deposit = left → cash, no refund", () => {
    expect(paymentBody(view(withDeposit("1240.00")), "promptpay", emptyRefund)).toEqual({ method: "cash", mode: "merge", reservationPaymentId: DEPOSIT });
  });

  it("deposit > left → cash plus the refund with a trimmed note and the change", () => {
    expect(paymentBody(view(withDeposit("1360.00")), "promptpay", { method: "cash", note: "  คืนเงินสดแล้ว " })).toEqual({
      method: "cash",
      mode: "merge",
      reservationPaymentId: DEPOSIT,
      refund: { method: "cash", note: "คืนเงินสดแล้ว", amount: "120.00" },
    });
  });
});

describe("closedToast (P-7)", () => {
  it("names the change, else the deposit taken", () => {
    expect(closedToast(view(withDeposit("1360.00")))).toBe("ปิดบิลแล้ว · คืนลูกค้า ฿120.00");
    expect(closedToast(view(withDeposit("1240.00")))).toBe("ปิดบิลแล้ว · หักมัดจำ ฿1,240.00");
  });
});
