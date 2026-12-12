import { ApiError } from "@/lib/api/errors";

export interface Failure {
  title: string;
  body: string | null;
}

/** What the editor's Alert says about a refused save or publish (brief "Error copy", P-10). */
export function failureOf(error: unknown): Failure {
  if (!(error instanceof ApiError) || error.code === "NETWORK_ERROR") return { title: "บันทึกไม่สำเร็จ — ลองอีกครั้ง", body: null };
  if (error.code === "RESERVATION_CONFLICT") {
    return { title: "ขายตั๋ววันนี้ไม่ได้ — มีงานเหมาร้าน", body: "คืนนั้นยืนยันเหมาร้านแล้ว · เลือกวันอื่น" };
  }
  return { title: error.message, body: null };
}
