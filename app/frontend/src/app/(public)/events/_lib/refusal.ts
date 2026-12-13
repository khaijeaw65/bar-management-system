import { ApiError } from "@/lib/api/errors";
import { dayLabel, monthLabel } from "./bangkok";

// P-7: what a refused send shows. Only VALIDATION_ERROR shows the server's message; anything unknown — a 5xx,
// the network, the client timeout — is "ส่งไม่สำเร็จ — ลองอีกครั้ง".

export interface ContactLink {
  text: string;
  href: string;
}

export interface RefusalCopy {
  status: "danger" | "warning";
  title: string;
  body: string | null;
  /** Appended to the body as a link ("หรือทักทาง LINE"). */
  contact: ContactLink | null;
  /** Inline on the date field. */
  dateError: string | null;
}

export interface RefusalContext {
  /** YYYY-MM-DD the guest picked */
  date: string | null;
  /** YYYY-MM, the last bookable month */
  horizonMonth: string;
  lineOaUrl: string | null;
  phone: string | null;
  /** BOT_CHECK_FAILED refusals in a row, this one included */
  botFailures: number;
}

const lineLink = (lineOaUrl: string | null): ContactLink | null =>
  lineOaUrl === null ? null : { text: " หรือทักทาง LINE", href: lineOaUrl };

function botContact(context: RefusalContext): ContactLink | null {
  if (context.botFailures < 2) return null;
  if (context.lineOaUrl !== null) return lineLink(context.lineOaUrl);
  return context.phone === null ? null : { text: " หรือโทรหาร้าน", href: `tel:${context.phone}` };
}

/** "ใน 1 นาที" under an hour, else "ใน 2 ชม."; unknown → "ภายหลัง". */
export function waitText(seconds: number | null): string {
  if (seconds === null) return "ลองใหม่ภายหลัง";
  if (seconds < 3600) return `ลองใหม่ได้อีกครั้งใน ${Math.max(1, Math.ceil(seconds / 60))} นาที`;
  return `ลองใหม่ได้อีกครั้งใน ${Math.ceil(seconds / 3600)} ชม.`;
}

const copy = (status: RefusalCopy["status"], title: string, rest: Partial<RefusalCopy> = {}): RefusalCopy => ({
  status,
  title,
  body: rest.body ?? null,
  contact: rest.contact ?? null,
  dateError: rest.dateError ?? null,
});

export function refusalCopy(error: unknown, context: RefusalContext): RefusalCopy {
  if (!(error instanceof ApiError)) return copy("danger", "ส่งไม่สำเร็จ — ลองอีกครั้ง");
  switch (error.code) {
    case "BOT_CHECK_FAILED":
      return copy("danger", "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ", { body: "ติ๊กยืนยันอีกครั้งแล้วกดส่ง", contact: botContact(context) });
    case "RESERVATION_CONFLICT":
      return copy("warning", "วันที่เลือกร้านปิดรับลูกค้าทั่วไป", {
        body: `${context.date === null ? "วันที่เลือก" : dayLabel(context.date)} มีงานเหมาร้าน — เลือกวันอื่น`,
        dateError: "วันที่เลือกปิดรับลูกค้าทั่วไป",
      });
    case "RATE_LIMITED":
      return copy("warning", "ส่งคำขอบ่อยเกินไป", { body: waitText(error.retryAfterSeconds), contact: lineLink(context.lineOaUrl) });
    case "RESERVATION_NOT_OPEN":
      return copy("warning", "ยังไม่เปิดรับจองวันนั้น", {
        body: `รับจองล่วงหน้าได้ถึงสิ้นเดือน ${monthLabel(context.horizonMonth)} — เลือกวันอื่น`,
        dateError: "เกินช่วงที่เปิดรับจอง",
      });
    case "VALIDATION_ERROR":
      return copy("danger", error.message);
    default:
      return copy("danger", "ส่งไม่สำเร็จ — ลองอีกครั้ง");
  }
}
