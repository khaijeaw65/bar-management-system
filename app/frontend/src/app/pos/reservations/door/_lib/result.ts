import { TicketUsedDataSchema, TicketWrongEventDataSchema, type TicketCheckInResult } from "@bar/contracts";
import { ApiError } from "@/lib/api/errors";
import { formatDay, splitRange } from "../../events/_lib/when";

// P-5: what the result card says about one check-in answer.
export type ResultTone = "success" | "danger" | "warning" | "neutral";

export interface DoorResult {
  tone: ResultTone;
  /** Null on a failure that says nothing about the ticket: no badge, no code. */
  badge: string | null;
  code: string | null;
  title: string;
  body: string | null;
  /** The buyer's next unused code (ใบถัดไป). */
  nextCode: string | null;
  offersSearch: boolean;
}

const YEAR_OFFSET = 543;
const BANGKOK_MS = 7 * 3600_000;

/** HH:MM in Bangkok. */
const clock = (iso: string) => splitRange(iso, iso).start;

/** "ส. 14 พ.ย. 2569" — the Buddhist year by hand: `Intl` disagrees between engines (when.ts). */
export function thaiDate(iso: string): string {
  return `${formatDay(iso)} ${new Date(Date.parse(iso) + BANGKOK_MS).getUTCFullYear() + YEAR_OFFSET}`;
}

export function validResult(data: TicketCheckInResult, eventTitle: string): DoorResult {
  const left = data.otherUnused.length;
  const parts = [`เช็กอินแล้ว ${clock(data.checkedInAt)}`, eventTitle, left === 0 ? null : `อีก ${left} ใบยังไม่เข้า`];
  return {
    tone: "success",
    badge: "ใช้ได้",
    code: data.shortCode,
    title: `${data.buyerName} · ใบที่ ${data.position} / ${data.holdQty}`,
    body: parts.filter((part) => part !== null).join(" · "),
    nextCode: data.otherUnused[0] ?? null,
    offersSearch: false,
  };
}

const refusal = (tone: ResultTone, badge: string, code: string, title: string, body: string): DoorResult => ({
  tone,
  badge,
  code,
  title,
  body,
  nextCode: null,
  offersSearch: false,
});

const FAILED: DoorResult = {
  tone: "danger",
  badge: null,
  code: null,
  title: "ตรวจไม่สำเร็จ — ลองอีกครั้ง",
  body: null,
  nextCode: null,
  offersSearch: false,
};

function used(data: unknown, code: string): DoorResult {
  const parsed = TicketUsedDataSchema.safeParse(data);
  if (!parsed.success) return FAILED;
  const by = parsed.data.checkedInByName === null ? "" : ` โดย ${parsed.data.checkedInByName}`;
  const body = `เช็กอิน ${clock(parsed.data.checkedInAt)}${by} — ถ้าลูกค้ายืนยันว่ายังไม่เข้า ให้เรียกผู้จัดการ`;
  return refusal("danger", "ใช้แล้ว", code, "ตั๋วนี้เข้างานไปแล้ว", body);
}

function wrongEvent(data: unknown, code: string): DoorResult {
  const parsed = TicketWrongEventDataSchema.safeParse(data);
  if (!parsed.success) return FAILED;
  const body = `${parsed.data.eventTitle} · ${thaiDate(parsed.data.startsAt)} — ใช้คืนนี้ไม่ได้`;
  return refusal("warning", "ผิดงาน", code, "ตั๋วของงานอื่น", body);
}

export function refusalResult(error: unknown, code: string): DoorResult {
  if (!(error instanceof ApiError)) return FAILED;
  if (error.code === "TICKET_USED") return used(error.data, code);
  if (error.code === "TICKET_WRONG_EVENT") return wrongEvent(error.data, code);
  if (error.code !== "TICKET_NOT_FOUND") return FAILED;
  const hint = "ตรวจตัวอักษรอีกครั้ง (รหัสไม่มี I, O, 0, 1) หรือค้นจากชื่อ / เบอร์";
  return { ...refusal("neutral", "ไม่พบ", code, "ไม่พบรหัสนี้", hint), offersSearch: true };
}
