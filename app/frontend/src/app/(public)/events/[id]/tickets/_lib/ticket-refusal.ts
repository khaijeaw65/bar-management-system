import { HoldLimitDataSchema, SoldOutDataSchema, type HoldLimitData } from "@bar/contracts";
import { ApiError } from "@/lib/api/errors";
import { formatTHB } from "@/lib/utils/format";
import { waitText } from "../../../_lib/refusal";

// P-4: what a refused hold or slip shows. Anything unknown — a 5xx, the network, the timeout — is the fallback.

export const SEND_FAILED = "ส่งไม่สำเร็จ — ลองอีกครั้ง";

export interface RefusalNotice {
  status: "danger" | "warning" | "accent";
  title: string;
  body: string | null;
}

/** The most seats a refusal still allows, and what set it. */
export interface SeatCap {
  reason: "per_order" | "per_phone" | "sold_out";
  seats: number;
}

export interface BuyContext {
  /** Seats the refused request asked for. */
  askedQty: number;
  maxPerPhone: number;
}

const notice = (status: RefusalNotice["status"], title: string, body: string | null = null): RefusalNotice => ({
  status,
  title,
  body,
});

function holdLimitOf(error: unknown): HoldLimitData | null {
  if (!(error instanceof ApiError) || error.code !== "HOLD_LIMIT") return null;
  const parsed = HoldLimitDataSchema.safeParse(error.data);
  return parsed.success ? parsed.data : null;
}

function soldOutOf(error: unknown): number | null {
  if (!(error instanceof ApiError) || error.code !== "SOLD_OUT") return null;
  const parsed = SoldOutDataSchema.safeParse(error.data);
  return parsed.success ? parsed.data.available : null;
}

export function seatCap(error: unknown): SeatCap | null {
  const available = soldOutOf(error);
  if (available !== null) return { reason: "sold_out", seats: available };
  const limit = holdLimitOf(error);
  if (limit === null || limit.reason === "rate") return null;
  return { reason: limit.reason, seats: limit.remaining };
}

const tooOften = (error: ApiError): RefusalNotice =>
  notice("warning", "ลองบ่อยเกินไป", waitText(error.retryAfterSeconds));

function capNotice(cap: SeatCap, context: BuyContext): RefusalNotice {
  if (cap.reason === "sold_out") {
    return notice(
      "warning",
      `ตั๋วเหลือ ${cap.seats} ใบ`,
      `ขอ ${context.askedQty} ใบไม่ได้ — ลดเหลือ ${cap.seats} ใบแล้วกดซื้อ · นับหลังหักคนที่กำลังชำระเงินอยู่`,
    );
  }
  if (cap.reason === "per_order") {
    return notice(
      "accent",
      `สูงสุด ${cap.seats} ใบต่อครั้ง`,
      `ปุ่ม + ปิดแล้ว · ต้องการมากกว่านี้ ซื้ออีกครั้งด้วยเบอร์เดิมได้รวมไม่เกิน ${context.maxPerPhone} ใบต่องาน`,
    );
  }
  const body = cap.seats === 0 ? "เบอร์นี้ซื้อครบแล้ว" : `เบอร์นี้ซื้อได้อีก ${cap.seats} ใบ`;
  return notice("warning", "เกินจำนวนที่ซื้อได้", body);
}

export function buyRefusal(error: unknown, context: BuyContext): RefusalNotice {
  if (!(error instanceof ApiError)) return notice("danger", SEND_FAILED);
  const cap = seatCap(error);
  if (cap !== null) return capNotice(cap, context);
  if (holdLimitOf(error)?.reason === "rate" || error.code === "RATE_LIMITED") return tooOften(error);
  if (error.code === "BOT_CHECK_FAILED") {
    return notice("danger", "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ", "ติ๊กยืนยันอีกครั้งแล้วกดซื้อ");
  }
  if (error.code === "VALIDATION_ERROR") return notice("danger", error.message);
  return notice("danger", SEND_FAILED);
}

export interface SlipNotice extends RefusalNotice {
  /** Show the venue's LINE and phone under the text. */
  contact: boolean;
  /** The hold is over: no QR, no other slip. */
  ended: boolean;
}

const slipNotice = (title: string, rest: Partial<Omit<SlipNotice, "title" | "status">> = {}): SlipNotice => ({
  status: "danger",
  title,
  body: rest.body ?? null,
  contact: rest.contact ?? false,
  ended: rest.ended ?? false,
});

const PROVIDER_CODES = new Set(["SLIP_INVALID", "SLIP_PENDING", "SLIP_SERVICE_UNAVAILABLE"]);
const RECEIVER_CODES = new Set(["SLIP_WRONG_RECEIVER", "SLIP_RECEIVER_UNCLEAR"]);

/** `NOT_FOUND` is not here: it drops the hold and goes back to the form. */
export function slipRefusal(error: unknown, amount: string): SlipNotice {
  if (!(error instanceof ApiError)) return slipNotice(SEND_FAILED);
  if (error.code === "HOLD_EXPIRED_SOLD_OUT") {
    const body = `เราได้รับสลิป ${formatTHB(amount)} แล้ว กรุณาติดต่อร้านเพื่อคืนเงิน`;
    return slipNotice("ที่เต็มแล้ว — ออกตั๋วไม่ได้", { body, contact: true, ended: true });
  }
  if (error.code === "SLIP_ALREADY_USED") return slipNotice("สลิปนี้ถูกใช้ไปแล้ว", { body: "ส่งสลิปของการโอนครั้งนี้" });
  if (error.code === "SLIP_AMOUNT_MISMATCH") {
    return slipNotice("ยอดในสลิปไม่ตรง — ติดต่อร้าน", { body: `ต้องโอน ${formatTHB(amount)}`, contact: true });
  }
  if (PROVIDER_CODES.has(error.code)) return slipNotice(error.message);
  if (RECEIVER_CODES.has(error.code)) return slipNotice(error.message, { contact: true });
  return slipNotice(SEND_FAILED);
}
