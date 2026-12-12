import { ApiError } from "@/lib/api/errors";

export interface Failure {
  title: string;
  body: string | null;
}

/** P-10: what the booking dialog's Alert says about a refused save. */
export function failureOf(error: unknown): Failure {
  if (!(error instanceof ApiError) || error.code === "NETWORK_ERROR") return { title: "บันทึกไม่สำเร็จ — ลองอีกครั้ง", body: null };
  if (error.code === "RESERVATION_CONFLICT") return { title: "จองไม่ได้ — ช่วงเวลานี้มีงานเหมาร้าน", body: "เลือกวันอื่น หรือแจ้งลูกค้า" };
  return { title: error.message, body: null };
}
