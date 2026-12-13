import type { Event } from "@bar/contracts";
import { formatTHB } from "@/lib/utils/format";
import { hasEnded } from "./filter";

// P-3: what a row says about its event.
export type Tone = "neutral" | "accent" | "success" | "info" | "muted";

export interface Badge {
  label: string;
  tone: Tone;
}

const KINDS: Record<Event["kind"], Badge> = {
  ticketed: { label: "ขายตั๋ว", tone: "accent" },
  open: { label: "เปิดปกติ", tone: "neutral" },
  private: { label: "ส่วนตัว", tone: "info" },
};

export const kindBadge = (event: Event): Badge => KINDS[event.kind];

export function statusBadge(event: Event, now: number): Badge {
  if (event.status === "draft") return { label: "ร่าง", tone: "neutral" };
  if (event.status === "cancelled") return { label: "ยกเลิกแล้ว", tone: "muted" };
  if (event.kind === "private") return { label: "ยืนยันแล้ว", tone: "success" };
  if (hasEnded(event, now)) return { label: "จบแล้ว", tone: "neutral" };
  return { label: "เผยแพร่แล้ว", tone: "success" };
}

/** BRIEF-145 P-5: price and seats sold, for a ticketed event that has both set. */
function ticketPart({ kind, ticketPrice, capacity, ticketsSold }: Event): string | null {
  if (kind !== "ticketed" || ticketPrice === null || capacity === null) return null;
  return `ตั๋ว ${formatTHB(ticketPrice)} · ขายแล้ว ${ticketsSold} / ${capacity}`;
}

export function subLine(event: Event): string {
  if (event.kind === "private") return "มาจากการจองเหมาร้าน · แก้ที่การจอง";
  const parts = [
    ticketPart(event),
    event.performerFee === null ? null : `ค่านักดนตรี ${formatTHB(event.performerFee)}`,
    event.posterKey === null ? "ไม่มีโปสเตอร์ — ใช้สีหมวด" : null,
  ];
  return parts.filter((part) => part !== null).join(" · ");
}

/** P-1 (BRIEF-115): a night report exists once a published event has started, of any kind. */
export function canReport(event: Event, now: number): boolean {
  return event.status === "published" && Date.parse(event.startsAt) <= now;
}

/** BRIEF-147 P-8: a published ticketed event has a ticket report, at any time. */
export function canTicketReport(event: Event): boolean {
  return event.kind === "ticketed" && event.status === "published";
}

/** Private and cancelled rows are the API's to refuse; an ended event is history. */
export function isEditable(event: Event, now: number): boolean {
  return event.kind !== "private" && event.status !== "cancelled" && !hasEnded(event, now);
}
