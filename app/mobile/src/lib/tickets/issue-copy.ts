import type { AdjustmentReason, OrderLine, Ticket, TicketIssueReason } from '@bar/contracts';
import { AdjustmentReasonSchema } from '@bar/contracts';
import { formatClock } from '../utils';

/** CD-08 §6 strings for detail and the issue flow. */
export const ISSUE_COPY = {
  report: 'รายงานปัญหา',
  reasonLabel: 'สาเหตุ',
  itemLabel: 'รายการที่มีปัญหา (ไม่บังคับ)',
  noteLabel: 'รายละเอียด',
  notePlaceholder: 'ต้องกรอกเมื่อเลือก อื่นๆ',
  noteRequired: 'กรอกรายละเอียดเมื่อเลือก อื่นๆ',
  cancel: 'ยกเลิก',
  alertTitle: 'มีปัญหากับออเดอร์นี้',
  substitute: 'แก้แล้ว ทำต่อ',
  escalate: 'ส่งให้ POS',
  escalated: 'ส่งให้ POS แล้ว',
  posOnlyHint: 'การลบหรือยกเลิกรายการทำที่ POS',
  substituteHint: 'ถ้าแก้เองได้แล้ว กดเพื่อทำต่อ — POS จะเห็นว่าแก้แล้ว',
  readOnly: 'บัญชีนี้ดูได้อย่างเดียว — ให้ผู้จัดการตรวจสิทธิ์',
  loadFailed: 'โหลดออเดอร์ไม่สำเร็จ',
  retry: 'ลองอีกครั้ง',
  viewIssue: 'ดูปัญหา',
  noFurtherWork: 'ไม่มีการทำงานต่อ',
  sentAt: (time: string) => `เสิร์ฟเมื่อ ${time} น.`,
} as const;

export const ISSUE_REASON_LABEL: Record<TicketIssueReason, string> = {
  out_of_stock: 'ของหมด',
  equipment: 'อุปกรณ์มีปัญหา',
  other: 'อื่นๆ',
};

/** Same labels as the POS void dialog (web `void-comp.ts`). */
const ADJUSTMENT_REASON_LABEL: Record<AdjustmentReason, string> = {
  out_of_stock: 'ของหมด',
  wrong_order: 'สั่งผิด',
  guest_changed: 'ลูกค้าเปลี่ยนใจ',
  spoiled: 'ของเสีย',
  special_service: 'บริการพิเศษ',
  other: 'อื่นๆ',
};

/**
 * "ยกเลิกโดย POS 20:41 น. · ลูกค้าเปลี่ยนใจ" or "ยกเลิก 1× ไฮเนเก้น · ของหมด (อัตโนมัติ)" (CD-08 §6,
 * DR-014 #3). A POS reason that is null or not in the void dialog's list gets no " · " suffix.
 */
export function cancellationLine(line: OrderLine): string | null {
  const c = line.cancellation;
  if (!c) return null;
  if (c.system) return `ยกเลิก ${line.quantity}× ${line.name} · ของหมด (อัตโนมัติ)`;
  const at = `ยกเลิกโดย POS ${formatClock(c.at)} น.`;
  const parsed = AdjustmentReasonSchema.safeParse(c.reason);
  return parsed.success ? `${at} · ${ADJUSTMENT_REASON_LABEL[parsed.data]}` : at;
}

/** "ยำหมูยอ · ของหมด" — the reported line (when one was picked) and the reason. */
export function issueSummary(ticket: Pick<Ticket, 'issue' | 'items'>): string | null {
  const issue = ticket.issue;
  if (!issue) return null;
  const item = ticket.items.find((l) => l.id === issue.itemId);
  return [item?.name, ISSUE_REASON_LABEL[issue.reason]].filter(Boolean).join(' · ');
}

/** "3 รายการ · 4 ชิ้น" — cancelled lines excluded (CD-08 §9 long orders). */
export function lineSummary(items: readonly OrderLine[]): string {
  const active = items.filter((l) => l.cancelledAt === null);
  const pieces = active.reduce((sum, l) => sum + l.quantity, 0);
  return `${active.length} รายการ · ${pieces} ชิ้น`;
}
