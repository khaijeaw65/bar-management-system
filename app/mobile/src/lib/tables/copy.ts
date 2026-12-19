import type { StaffCall, TableSummary } from '@bar/contracts';

/** CD-08 §6 strings used by the tables tab and its summary sheet. */
export const TABLES_COPY = {
  title: 'โต๊ะ',
  tables: 'โต๊ะ',
  counters: 'เคาน์เตอร์',
  empty: 'ยังไม่มีโต๊ะ',
  loadFailedTitle: 'โหลดโต๊ะไม่สำเร็จ',
  loadFailedBody: 'ตรวจการเชื่อมต่อแล้วลองอีกครั้ง',
  retry: 'ลองอีกครั้ง',
  disconnectedBody: 'สถานะโต๊ะอาจไม่ล่าสุด กำลังเชื่อมต่อใหม่',
  waiting: 'ยังไม่เสิร์ฟ',
  served: 'เสิร์ฟแล้ว',
  nothingWaiting: 'ไม่มีออเดอร์ค้าง',
  posNote: 'ชำระเงินและปิดโต๊ะทำที่ POS',
  posNotePending: 'ยืนยันเองและปิดโต๊ะทำที่ POS',
  acknowledge: 'รับทราบ',
  ackFailedTitle: 'บันทึกไม่สำเร็จ',
  ackFailedBody: 'สถานะยังไม่เปลี่ยน ตรวจการเชื่อมต่อแล้วกดอีกครั้ง',
} as const;

/** "ใช้งาน 9 · ว่าง 4" — busy = the seat has a live visit. */
export function occupancyLine(seats: readonly TableSummary[]): string {
  const busy = seats.filter((s) => s.currentVisit !== null).length;
  return `ใช้งาน ${busy} · ว่าง ${seats.length - busy}`;
}

/** Tile cue per call reason — POS wording (BRIEF-051). */
export function callReasonText(call: StaffCall): string {
  if (call.reason === 'bill') return 'เรียกเช็คบิล';
  if (call.reason === 'transfer') return 'แจ้งโอนแล้ว';
  return call.note ? `เรียกพนักงาน · ${call.note}` : 'เรียกพนักงาน';
}

/** A transfer call is cleared by the POS payment flow (BRIEF-052) — the phone never acknowledges it. */
export function canAcknowledge(call: StaffCall | null): call is StaffCall {
  return call !== null && call.reason !== 'transfer';
}

export function callToastLabel(seatLabel: string): string {
  return `${seatLabel} เรียกพนักงาน`;
}

export function answeredToastLabel(name: string, seatLabel: string): string {
  return `${name} รับเรียก ${seatLabel} แล้ว`;
}

export function callToastId(seatId: string): string {
  return `staff-call-${seatId}`;
}
