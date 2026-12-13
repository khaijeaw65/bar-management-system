import type { PermissionCode, Reservation } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { reservationSeed } from "@/mocks/reservations";
import {
  canCollect,
  collectLabel,
  doneToast,
  feeText,
  moneyOf,
  paymentFailure,
  qrRefusal,
  recordBody,
  resolveButton,
  resolveKinds,
  resolveRequest,
  resolveTitle,
  sheetTitle,
  slipRefusal,
  type Money,
} from "./payment";

const seed = reservationSeed(false, false, true);
const guest = (name: string): Reservation => {
  const found = seed.find((row) => row.guestName === name);
  if (!found) throw new Error(name);
  return found;
};
const money = (row: Reservation, kind: "deposit" | "fee"): Money => {
  const found = moneyOf(row, kind);
  if (!found) throw new Error(`${row.guestName} ${kind}`);
  return found;
};
const owner = () => true;
const staff = (code: PermissionCode) => code === "reservation:write";
const refused = (status: number, code: string, message = "server says") => new ApiError(status, code, message, null);

describe("payment badges (P-2)", () => {
  it("pending money on a booked booking is collectable per permission; paid or cancelled is not", () => {
    expect(canCollect(guest("คุณซี"), "deposit", staff)).toBe(true);
    expect(canCollect(guest("คุณบี"), "deposit", owner)).toBe(false);
    expect(canCollect(guest("คุณพลอย"), "fee", owner)).toBe(true);
    expect(canCollect(guest("คุณพลอย"), "fee", staff)).toBe(false);
    expect(canCollect({ ...guest("คุณซี"), status: "cancelled" }, "deposit", owner)).toBe(false);
    expect(canCollect(guest("คุณจี"), "deposit", owner)).toBe(false);
  });

  it("labels and the fee badge text", () => {
    expect(collectLabel(guest("คุณซี"), "deposit", money(guest("คุณซี"), "deposit"))).toBe("รับมัดจำ คุณซี ฿200.00");
    expect(collectLabel(guest("คุณพลอย"), "fee", money(guest("คุณพลอย"), "fee"))).toBe("รับค่าเหมาร้าน คุณพลอย ฿5,000.00");
    expect(feeText(guest("คุณพลอย"))).toBe("ค่าเหมา ฿5,000 รอสลิป");
    expect(feeText(guest("คุณซี"))).toBeNull();
  });
});

describe("payment sheet (P-3 – P-6)", () => {
  it("titles", () => {
    expect(sheetTitle(guest("คุณซี"), "deposit", money(guest("คุณซี"), "deposit"))).toBe("มัดจำ ฿200.00 · คุณซี 2 คน");
    expect(sheetTitle(guest("คุณพลอย"), "fee", money(guest("คุณพลอย"), "fee"))).toBe("ค่าเหมาร้าน ฿5,000.00 · คุณพลอย 40 คน");
  });

  it("QR refusals", () => {
    expect(qrRefusal(refused(409, "PROMPTPAY_NOT_SET"))?.title).toBe("ยังไม่ได้ตั้งพร้อมเพย์ของร้าน");
    expect(qrRefusal(refused(409, "PAYMENT_MODE_UNAVAILABLE"))).toEqual({
      title: "โหมดการชำระเงินนี้ยังไม่พร้อม",
      body: "ให้เจ้าของตั้งใน ตั้งค่า › ร้าน › การชำระเงิน · ระหว่างนี้ใช้ บันทึกเอง",
    });
    expect(qrRefusal(refused(409, "RESERVATION_NOT_OPEN"))).toBeNull();
  });

  it("slip refusals: every SLIP_* code, the locked-amount copy, unknown codes fall back to the server", () => {
    expect(slipRefusal(refused(409, "SLIP_ALREADY_USED"))).toBe("สลิปนี้ใช้แล้ว");
    expect(slipRefusal(refused(422, "SLIP_AMOUNT_SHORT"))).toBe("ยอดในสลิปน้อยกว่ายอดที่ล็อก");
    expect(slipRefusal(refused(503, "SLIP_SERVICE_UNAVAILABLE"))).toBe("ตรวจสลิปไม่ได้ชั่วคราว");
    expect(slipRefusal(refused(422, "SLIP_NEW_CODE", "ใหม่"))).toBe("ใหม่");
    expect(slipRefusal(refused(409, "INVALID_STATE_TRANSITION"))).toBeNull();
  });

  it("record body: blank note left out; required after a refused slip", () => {
    expect(recordBody({ method: "promptpay", note: "  " }, false)).toEqual({ body: { method: "promptpay" } });
    expect(recordBody({ method: "cash", note: " จ่ายหน้าร้าน " }, false)).toEqual({ body: { method: "cash", note: "จ่ายหน้าร้าน" } });
    expect(recordBody({ method: "cash", note: "" }, true)).toEqual({ error: "ใส่เหตุผลที่บันทึกเอง" });
  });
});

describe("resolve dialog (P-7, P-8)", () => {
  it("kinds still paid on a cancelled booking", () => {
    expect(resolveKinds(guest("คุณคิม"))).toEqual(["deposit"]);
    expect(resolveKinds(guest("คุณนก"))).toEqual(["deposit", "fee"]);
    expect(resolveKinds(guest("คุณบี"))).toEqual([]);
  });

  it("title and buttons", () => {
    expect(resolveTitle(guest("คุณคิม"), "deposit", money(guest("คุณคิม"), "deposit"))).toBe("มัดจำ ฿400.00 · คุณคิม 4 คน (ยกเลิกแล้ว)");
    expect(resolveButton("deposit", "refund", money(guest("คุณคิม"), "deposit"))).toBe("คืนมัดจำ ฿400.00");
    expect(resolveButton("fee", "forfeit", money(guest("คุณนก"), "fee"))).toBe("ริบค่าเหมาร้าน ฿5,000.00");
  });

  it("requests: the reason prefixes the note; a refund needs a typed note", () => {
    const base = { reason: "ลูกค้ายกเลิก", method: "transfer", note: "" } as const;
    expect(resolveRequest({ ...base, choice: "refund", note: "โอนคืนแล้ว" })).toEqual({
      action: "refund",
      body: { method: "transfer", note: "ลูกค้ายกเลิก · โอนคืนแล้ว" },
    });
    expect(resolveRequest({ ...base, choice: "forfeit", reason: "ไม่มา" })).toEqual({ action: "forfeit", body: { note: "ไม่มา" } });
    expect(resolveRequest({ ...base, choice: "refund" })).toEqual({ error: "กรุณาระบุหมายเหตุการคืนเงิน" });
  });
});

describe("outcomes (P-9)", () => {
  it("toasts", () => {
    expect(doneToast(guest("คุณซี"), "deposit", money(guest("คุณซี"), "deposit"), "collect")).toBe("รับมัดจำแล้ว · คุณซี ฿200.00");
    expect(doneToast(guest("คุณพลอย"), "fee", money(guest("คุณพลอย"), "fee"), "collect")).toBe("รับค่าเหมาร้านแล้ว · คุณพลอย ฿5,000.00");
    expect(doneToast(guest("คุณคิม"), "deposit", money(guest("คุณคิม"), "deposit"), "refund")).toBe("คืนมัดจำแล้ว · คุณคิม ฿400.00");
    expect(doneToast(guest("คุณนก"), "fee", money(guest("คุณนก"), "fee"), "forfeit")).toBe("ริบค่าเหมาร้านแล้ว · คุณนก ฿5,000.00");
  });

  it("failures", () => {
    expect(paymentFailure(new ApiError(403, "FORBIDDEN", "x", { missing: ["event:manage"] }), "fee")).toEqual({ kind: "denied" });
    expect(paymentFailure(refused(409, "INVALID_STATE_TRANSITION"), "deposit")).toEqual({ kind: "changed", toast: "มัดจำนี้เปลี่ยนสถานะแล้ว" });
    expect(paymentFailure(refused(409, "RESERVATION_NOT_OPEN"), "fee")).toEqual({ kind: "changed", toast: "ค่าเหมาร้านนี้เปลี่ยนสถานะแล้ว" });
    expect(paymentFailure(refused(404, "NOT_FOUND"), "deposit")).toEqual({ kind: "changed", toast: "มัดจำนี้เปลี่ยนสถานะแล้ว" });
    expect(paymentFailure(refused(400, "VALIDATION_ERROR", "หมายเหตุยาวเกิน 500 ตัวอักษร"), "deposit")).toEqual({
      kind: "alert",
      title: "หมายเหตุยาวเกิน 500 ตัวอักษร",
    });
    expect(paymentFailure(new Error("offline"), "deposit")).toEqual({ kind: "alert", title: "บันทึกไม่สำเร็จ — ลองอีกครั้ง" });
  });
});
