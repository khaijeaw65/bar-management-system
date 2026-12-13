import { ApiError } from "@/lib/api/errors";

/** The PIN line under the pad (ui.md Action table: PIN_INVALID → inline). */
export function pinErrorText(error: unknown): string | null {
  if (error === null) return null;
  if (error instanceof ApiError && error.code === "PIN_INVALID") return "PIN ไม่ถูกต้อง — ลองอีกครั้ง";
  return error instanceof Error ? error.message : "ลบไม่สำเร็จ — ลองอีกครั้ง";
}

/** Server messages of a 400, or the error's own message. */
export function serverMessages(error: unknown): string[] {
  if (error instanceof ApiError && Array.isArray(error.data)) return error.data.map(String);
  return error instanceof Error ? [error.message] : [];
}
