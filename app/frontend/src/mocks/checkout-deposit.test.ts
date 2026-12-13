import { PaymentAttemptSchema, VisitDetailSchema, type CreatePayment, type PaymentAttempt } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { apiPost } from "@/lib/api/client";
import { createPayment as guestCreatePayment, placeOrder } from "@/lib/api/customer";
import { ApiError } from "@/lib/api/errors";
import { cancelPayment, markPaymentPaid } from "@/lib/api/payments";
import { getVisit } from "@/lib/api/visits";
import { CHECKOUT_STORAGE_KEY, depositId, depositVisitId } from "./checkout-deposit";
import { customerMockControls } from "./customer";

// BRIEF-137 P-9: the E⑦ deposit rules on the mock floor's T3 visit (bill ฿1,240.00).
const T3 = depositVisitId;

function preset(control: { deposit: string; staleDeposit?: true; billChanged?: true }) {
  sessionStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify(control));
}

function pay(body: CreatePayment): Promise<PaymentAttempt> {
  return apiPost(`/visits/${T3}/payments`, body, PaymentAttemptSchema, { idempotencyKey: crypto.randomUUID() });
}

async function refusal(call: Promise<unknown>): Promise<ApiError> {
  const error = await call.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw new Error("expected an ApiError");
  return error;
}

function partOf(attempt: PaymentAttempt, index: number) {
  const part = attempt.parts[index];
  if (!part) throw new Error(`attempt has no part ${index + 1}`);
  return part;
}

const withDeposit = { method: "promptpay", mode: "merge", reservationPaymentId: depositId } as const;

describe("checkout deposit mocks (BRIEF-137 P-9)", () => {
  it("no control → no deposit, today's visit", async () => {
    const visit = await getVisit(T3);
    expect(VisitDetailSchema.safeParse(visit).success).toBe(true);
    expect(visit.deposit).toBeNull();
    expect(visit.bill).toMatchObject({ total: "1240.00", paid: "0.00", remaining: "1240.00" });
  });

  it("deposit < bill, QR → a held pair; part 1 is refused; part 2 paid settles both and applies the deposit", async () => {
    preset({ deposit: "600.00" });
    expect((await getVisit(T3)).deposit).toEqual({ reservationPaymentId: depositId, amount: "600.00", status: "paid" });

    const attempt = await pay(withDeposit);
    expect(attempt.total).toBe("1240.00");
    const held = partOf(attempt, 0);
    const rest = partOf(attempt, 1);
    expect(held).toMatchObject({ partNo: 1, partCount: 2, amount: "600.00", method: "promptpay", status: "pending", qrPayload: null });
    expect(rest).toMatchObject({ partNo: 2, partCount: 2, amount: "640.00", method: "promptpay", status: "pending" });
    expect(rest.qrPayload).not.toBeNull();

    const visit = await getVisit(T3);
    expect(VisitDetailSchema.safeParse(visit).success).toBe(true);
    expect(visit.payments[0]?.parts.map((part) => part.partNo)).toEqual([1, 2]);
    expect(visit.bill.locked).toBe(true);

    expect((await refusal(markPaymentPaid(held.id, { via: "manual", reason: "direct_transfer" }))).code).toBe("INVALID_STATE_TRANSITION");
    expect((await refusal(cancelPayment(held.id))).code).toBe("INVALID_STATE_TRANSITION");

    const paid = await markPaymentPaid(rest.id, { via: "manual", reason: "direct_transfer" });
    expect(paid).toMatchObject({ amount: "640.00", status: "completed" });
    const after = await getVisit(T3);
    expect(after.payments[0]?.parts.map((part) => part.status)).toEqual(["completed", "completed"]);
    expect(after.payments[0]?.parts[0]?.confirmedVia).toBe("slip_verify");
    expect(after.deposit?.status).toBe("applied");
    expect(after.bill).toMatchObject({ paid: "1240.00", remaining: "0.00", locked: false });
  });

  it("deposit < bill, cash → both parts completed at once", async () => {
    preset({ deposit: "600.00" });
    const attempt = await pay({ ...withDeposit, method: "cash" });
    expect(attempt.parts.map((part) => [part.amount, part.status])).toEqual([
      ["600.00", "completed"],
      ["640.00", "completed"],
    ]);
    const visit = await getVisit(T3);
    expect(visit.deposit?.status).toBe("applied");
    expect(visit.bill).toMatchObject({ paid: "1240.00", remaining: "0.00" });
  });

  it("cancelling part 2 cancels the held part with the same reason and puts back the full remaining", async () => {
    preset({ deposit: "600.00" });
    const attempt = await pay(withDeposit);
    await cancelPayment(partOf(attempt, 1).id);
    const visit = await getVisit(T3);
    expect(visit.payments[0]?.parts.map((part) => [part.status, part.statusReason])).toEqual([
      ["cancelled", "staff_cancel"],
      ["cancelled", "staff_cancel"],
    ]);
    expect(visit.deposit?.status).toBe("paid");
    expect(visit.bill).toMatchObject({ paid: "0.00", remaining: "1240.00", locked: false });
  });

  it("deposit > bill: no refund → 400; a wrong amount → BILL_CHANGED; the change → one completed part", async () => {
    preset({ deposit: "1360.00" });
    const missing = await refusal(pay({ ...withDeposit, method: "cash" }));
    expect([missing.status, missing.code, missing.message]).toEqual([400, "VALIDATION_ERROR", "ระบุวิธีคืนเงินและหมายเหตุ"]);
    const wrong = await refusal(pay({ ...withDeposit, method: "cash", refund: { method: "cash", note: "x", amount: "100.00" } }));
    expect([wrong.status, wrong.code]).toEqual([409, "BILL_CHANGED"]);

    const attempt = await pay({ ...withDeposit, method: "cash", refund: { method: "transfer", note: "โอนคืน", amount: "120.00" } });
    expect(attempt.parts).toHaveLength(1);
    expect(attempt.parts[0]).toMatchObject({ partNo: 1, partCount: 1, amount: "1240.00", method: "promptpay", status: "completed", confirmedVia: "slip_verify" });
    const visit = await getVisit(T3);
    expect(visit.deposit?.status).toBe("applied");
    expect(visit.bill).toMatchObject({ paid: "1240.00", remaining: "0.00" });
  });

  it("deposit = bill → one completed part, no refund needed", async () => {
    preset({ deposit: "1240.00" });
    const attempt = await pay({ ...withDeposit, method: "cash" });
    expect(attempt.parts[0]).toMatchObject({ amount: "1240.00", status: "completed" });
  });

  it("billChanged raises the bill by ฿20.00 once, then the new change is accepted", async () => {
    preset({ deposit: "1360.00", billChanged: true });
    const changed = await refusal(pay({ ...withDeposit, method: "cash", refund: { method: "cash", note: "x", amount: "120.00" } }));
    expect([changed.status, changed.code, changed.message]).toEqual([409, "BILL_CHANGED", "ยอดเปลี่ยนแล้ว — โหลดบิลใหม่"]);
    expect((await getVisit(T3)).bill).toMatchObject({ total: "1260.00", remaining: "1260.00" });
    expect(JSON.parse(String(sessionStorage.getItem(CHECKOUT_STORAGE_KEY)))).toMatchObject({ billChanged: false });

    const attempt = await pay({ ...withDeposit, method: "cash", refund: { method: "cash", note: "x", amount: "100.00" } });
    expect(attempt.parts[0]).toMatchObject({ amount: "1260.00", status: "completed" });
  });

  it("staleDeposit → DEPOSIT_ALREADY_APPLIED, the deposit is applied and already in the paid amount", async () => {
    preset({ deposit: "600.00", staleDeposit: true });
    const stale = await refusal(pay(withDeposit));
    expect([stale.status, stale.code, stale.message]).toEqual([409, "DEPOSIT_ALREADY_APPLIED", "มัดจำนี้ถูกใช้ไปแล้ว — โหลดบิลใหม่"]);
    const visit = await getVisit(T3);
    expect(visit.deposit?.status).toBe("applied");
    expect(visit.bill).toMatchObject({ paid: "600.00", remaining: "640.00", locked: false });
    expect((await refusal(pay(withDeposit))).code).toBe("DEPOSIT_ALREADY_APPLIED");
  });

  it("a reservationPaymentId that is not the paid deposit → DEPOSIT_ALREADY_APPLIED", async () => {
    expect((await refusal(pay(withDeposit))).code).toBe("DEPOSIT_ALREADY_APPLIED");
  });

  it("guest self-pay with needsCashier → DEPOSIT_NEEDS_CASHIER", async () => {
    await placeOrder({ items: [{ variantId: "c0000000-0000-4000-8000-000000000111", quantity: 1 }] }, crypto.randomUUID());
    customerMockControls.needsCashier();
    const refused = await refusal(guestCreatePayment(crypto.randomUUID()));
    expect([refused.status, refused.code, refused.message]).toEqual([409, "DEPOSIT_NEEDS_CASHIER", "มีมัดจำ — เรียกพนักงานเพื่อชำระ"]);
  });
});
