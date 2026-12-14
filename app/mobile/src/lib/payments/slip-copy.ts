/**
 * One map for every slip outcome (CD-29 `Screen.dc.html` renderVals AL / PN). Dispatch on `error.code` only —
 * never on the HTTP status, never on `ApiError.message` (server text says "ยืนยันด้วยตนเอง"; DR-027: no manual
 * confirm on the phone). Unknown code → the network row.
 */
export type SlipTone = 'warning' | 'info' | 'danger' | 'neutral';
export type SlipAction = 'rescan' | 'retry' | 'photo' | 'back';

export interface SlipOutcome {
  /** `alert` = over the paused camera; `panel` = full result panel. */
  kind: 'alert' | 'panel';
  tone: SlipTone;
  title: string;
  body: string;
  note?: string;
  primary: SlipAction;
  primaryLabel: string;
  secondary?: SlipAction;
  secondaryLabel?: string;
  /** Refetch `/tables` (the part is gone). */
  refetchTables?: boolean;
  /** Refetch `/me/permissions` (403). */
  refetchPermissions?: boolean;
}

const POS_NOTE = 'บิลยังรอโอน — ไม่มีการยืนยันบนโทรศัพท์';
const BACK = { primary: 'back', primaryLabel: 'กลับไปที่โต๊ะ' } as const;
const BACK_GHOST = { secondary: 'back', secondaryLabel: 'กลับไปที่โต๊ะ' } as const;

const NETWORK: SlipOutcome = {
  kind: 'alert',
  tone: 'danger',
  title: 'ตรวจสลิปไม่สำเร็จ ลองอีกครั้ง',
  body: 'ส่งสลิปเดิมซ้ำได้ — ไม่ยืนยันซ้ำ',
  primary: 'retry',
  primaryLabel: 'ลองอีกครั้ง',
  ...BACK_GHOST,
};

const INVALID: SlipOutcome = {
  kind: 'alert',
  tone: 'warning',
  title: 'อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป',
  body: 'ให้ลูกค้าเปิดสลิปให้เห็น QR ชัด ๆ แล้วสแกนอีกครั้ง หรือถ่ายรูปทั้งใบ',
  primary: 'rescan',
  primaryLabel: 'สแกนใหม่',
  secondary: 'photo',
  secondaryLabel: 'ถ่ายรูปแทน',
};

const GONE: SlipOutcome = {
  kind: 'panel',
  tone: 'info',
  title: 'รายการนี้ชำระแล้วหรือถูกยกเลิก — ดูที่ POS',
  body: 'อาจมีคนยืนยันหรือยกเลิกที่ POS ไปก่อน',
  note: 'โหลดรายการโต๊ะใหม่แล้ว',
  refetchTables: true,
  ...BACK,
};

function moneyPanel(title: string): SlipOutcome {
  return { kind: 'panel', tone: 'danger', title, body: 'แจ้งแคชเชียร์ที่ POS', note: POS_NOTE, ...BACK };
}

const OUTCOMES: Record<string, SlipOutcome> = {
  SLIP_INVALID: INVALID,
  VALIDATION_ERROR: INVALID,
  SLIP_PENDING: {
    kind: 'alert',
    tone: 'info',
    title: 'สลิปยังไม่พร้อม — รอ 5 นาทีแล้วสแกนใหม่',
    body: 'ธนาคารยังไม่ส่งข้อมูลสลิปนี้ · บิลยังรอโอนอยู่',
    primary: 'rescan',
    primaryLabel: 'สแกนใหม่',
    ...BACK_GHOST,
  },
  SLIP_ALREADY_USED: moneyPanel('สลิปนี้ใช้แล้ว'),
  SLIP_WRONG_RECEIVER: moneyPanel('โอนเข้าบัญชีอื่น'),
  SLIP_AMOUNT_SHORT: moneyPanel('ยอดในสลิปน้อยกว่าบิล'),
  SLIP_RECEIVER_UNCLEAR: {
    kind: 'panel',
    tone: 'warning',
    title: 'ตรวจบัญชีรับไม่ชัด — ยืนยันที่ POS',
    body: 'แคชเชียร์ตรวจสลิปและยืนยันเองที่ POS',
    note: POS_NOTE,
    ...BACK,
  },
  SLIP_SERVICE_UNAVAILABLE: {
    kind: 'panel',
    tone: 'warning',
    title: 'ตรวจสลิปไม่ได้ชั่วคราว — ยืนยันที่ POS',
    body: 'ระบบตรวจสลิปของธนาคารไม่ตอบ · แคชเชียร์ยืนยันเองที่ POS',
    note: POS_NOTE,
    ...BACK,
  },
  INVALID_STATE_TRANSITION: GONE,
  NOT_FOUND: GONE,
  FORBIDDEN: {
    kind: 'panel',
    tone: 'danger',
    title: 'บัญชีนี้ไม่มีสิทธิ์รับชำระ',
    body: 'ต้องใช้สิทธิ์ เปิดบิลชำระเงิน (payments:create)',
    note: 'ให้ผู้จัดการตรวจสิทธิ์ หรือให้แคชเชียร์ยืนยันที่ POS',
    refetchPermissions: true,
    ...BACK,
  },
};

export function slipOutcomeForCode(code: string): SlipOutcome {
  return OUTCOMES[code] ?? NETWORK;
}

/** Capture or resize failed — nothing was sent. */
export const CAPTURE_FAILED: SlipOutcome = {
  kind: 'alert',
  tone: 'danger',
  title: 'ถ่ายรูปไม่สำเร็จ — ลองใหม่หรือยืนยันที่ POS',
  body: 'ยังไม่ได้ส่งรูป · บิลยังรอโอนอยู่',
  primary: 'photo',
  primaryLabel: 'ลองใหม่',
  ...BACK_GHOST,
};
