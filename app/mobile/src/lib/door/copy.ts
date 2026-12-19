import { TicketUsedDataSchema, TicketWrongEventDataSchema, type TicketCheckInResult } from '@bar/contracts';
import { ApiError } from '../api/client';
import { bangkokClock, bangkokLongDate } from './bangkok';

export type DoorTone = 'success' | 'warning' | 'danger' | 'neutral';

/** What the result card shows (CD-23 `RES`). `next` is the code ใบถัดไป checks. */
export interface DoorCard {
  tone: DoorTone;
  badge: string;
  code: string;
  title?: string;
  sub?: string;
  body: string;
  next?: string;
}

const MANAGER_LINE = 'ถ้าลูกค้ายืนยันว่ายังไม่เข้า ให้เรียกผู้จัดการ';

export function checkInCard(result: TicketCheckInResult, eventTitle: string): DoorCard {
  const others = result.otherUnused.length;
  const parts = [`เช็กอินแล้ว ${bangkokClock(result.checkedInAt)}`, eventTitle];
  if (others > 0) parts.push(`อีก ${others} ใบยังไม่เข้า`);
  return {
    tone: 'success',
    badge: 'ใช้ได้',
    code: result.shortCode,
    sub: `${result.buyerName} · ใบที่ ${result.position} / ${result.holdQty}`,
    body: parts.join(' · '),
    next: result.otherUnused[0],
  };
}

/** The card for a refused or failed check-in; `code` is the code read, "—" when it was not a ticket code. */
export function failureCard(error: unknown, code: string): DoorCard {
  if (error instanceof ApiError) {
    if (error.code === 'TICKET_USED') {
      const used = TicketUsedDataSchema.safeParse(error.data);
      if (used.success) {
        const by = used.data.checkedInByName ? ` โดย ${used.data.checkedInByName}` : '';
        return {
          tone: 'danger',
          badge: 'ใช้แล้ว',
          code,
          title: 'ตั๋วนี้เข้างานไปแล้ว',
          body: `เช็กอิน ${bangkokClock(used.data.checkedInAt)}${by} — ${MANAGER_LINE}`,
        };
      }
    }
    if (error.code === 'TICKET_WRONG_EVENT') {
      const other = TicketWrongEventDataSchema.safeParse(error.data);
      if (other.success) {
        return {
          tone: 'warning',
          badge: 'ผิดงาน',
          code,
          title: 'ตั๋วของงานอื่น',
          body: `${other.data.eventTitle} · ${bangkokLongDate(other.data.startsAt)} — ใช้คืนนี้ไม่ได้`,
        };
      }
    }
    if (error.code === 'TICKET_NOT_FOUND') {
      return {
        tone: 'neutral',
        badge: 'ไม่พบ',
        code,
        title: 'ไม่พบรหัสนี้',
        body: 'ตรวจตัวอักษรอีกครั้ง (รหัสไม่มี I, O, 0, 1) หรือกด พิมพ์รหัส',
      };
    }
  }
  return { tone: 'danger', badge: 'ตรวจไม่สำเร็จ', code, body: 'ลองอีกครั้ง' };
}

/** A read that is not a ticket code never reaches the server: the same card as "unknown code", code shown as "—". */
export function notFoundCard(code: string): DoorCard {
  return failureCard(new ApiError(404, 'TICKET_NOT_FOUND', 'not a ticket code'), code);
}
