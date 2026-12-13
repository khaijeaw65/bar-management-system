import type { UnavailableReason } from '@bar/contracts';
import type { CartState } from './cart';

/** Void-line label (CD-14 §6 · C6: out_of_stock reads like sold_out). */
export function voidLineLabel(reason: UnavailableReason): string {
  return reason === 'out_of_window' ? 'หมดเวลาโปร — ลบออกเพื่อส่งต่อ' : 'หมดแล้ว — ลบออกเพื่อส่งต่อ';
}

export interface SendAlertCopy {
  status: 'danger' | 'warning';
  title: string;
  description: string | null;
  action: { kind: 'retry' | 'back'; label: string } | null;
}

/** CD-14 cart·5 / ·6 / ·7 / ·9 / ·11 copy for the last send failure; null when nothing failed. */
export function sendAlertCopy(state: CartState): SendAlertCopy | null {
  const failure = state.failure;
  if (!failure) return null;
  switch (failure.kind) {
    case 'network':
      return {
        status: 'danger',
        title: 'ส่งออเดอร์ไม่สำเร็จ ลองอีกครั้ง',
        description: 'ตะกร้ายังอยู่ครบ — ส่งซ้ำจะไม่เกิดออเดอร์ซ้ำ',
        action: { kind: 'retry', label: 'ลองส่งอีกครั้ง' },
      };
    case 'unavailable': {
      const reasons = state.lines.flatMap((line) => (line.unavailable ? [line.unavailable] : []));
      const soldOut = reasons.some((reason) => reason !== 'out_of_window');
      return soldOut
        ? { status: 'warning', title: `มีรายการที่หมดแล้ว ${reasons.length} รายการ`, description: 'ลบออกก่อนจึงจะส่งได้', action: null }
        : {
            status: 'warning',
            title: `โปรหมดเวลาแล้ว ${reasons.length} รายการ`,
            description: 'โปรนี้หมดเวลาแล้ว — ลบออก หรือสั่งเมนูปกติแทน',
            action: null,
          };
    }
    case 'closed':
      return {
        status: 'danger',
        title: 'โต๊ะนี้ถูกปิดแล้ว',
        description: 'ออเดอร์ไม่ถูกส่ง เลือกโต๊ะใหม่จากคิวออเดอร์',
        action: { kind: 'back', label: 'กลับไปคิวออเดอร์' },
      };
    case 'forbidden':
      return {
        status: 'danger',
        title: 'บัญชีนี้ไม่มีสิทธิ์ส่งออเดอร์แล้ว',
        description: 'ตะกร้ายังอยู่ — ให้ผู้จัดการตรวจสิทธิ์ หรือให้พนักงานอื่นส่งแทน',
        action: null,
      };
    case 'rejected':
      return { status: 'danger', title: failure.message, description: null, action: null };
  }
}
