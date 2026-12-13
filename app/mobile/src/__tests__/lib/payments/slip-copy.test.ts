import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { slipOutcomeForCode } from '../../../lib/payments/slip-copy';

const CONTROLLER_SLIP_CODES = [
  'SLIP_INVALID',
  'VALIDATION_ERROR',
  'SLIP_PENDING',
  'SLIP_SERVICE_UNAVAILABLE',
  'SLIP_WRONG_RECEIVER',
  'SLIP_RECEIVER_UNCLEAR',
  'SLIP_AMOUNT_SHORT',
  'SLIP_ALREADY_USED',
  'INVALID_STATE_TRANSITION',
  'NOT_FOUND',
  'FORBIDDEN',
] as const;

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === '__tests__') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe('slipOutcomeForCode & no manual confirm (BRIEF-077 AC 6)', () => {
  it('maps every backend slip/payment error code to its CD-29 copy and never shows ยืนยันด้วยตนเอง', () => {
    for (const code of CONTROLLER_SLIP_CODES) {
      const outcome = slipOutcomeForCode(code);
      expect(outcome.title.length).toBeGreaterThan(0);
      expect(outcome.title).not.toContain('ยืนยันด้วยตนเอง');
      expect(outcome.body ?? '').not.toContain('ยืนยันด้วยตนเอง');
      expect(outcome.note ?? '').not.toContain('ยืนยันด้วยตนเอง');
    }

    expect(slipOutcomeForCode('SLIP_INVALID')).toMatchObject({
      kind: 'alert',
      title: 'อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป',
      primaryLabel: 'สแกนใหม่',
      secondaryLabel: 'ถ่ายรูปแทน',
    });
    expect(slipOutcomeForCode('VALIDATION_ERROR')).toMatchObject({
      kind: 'alert',
      title: 'อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป',
    });
    expect(slipOutcomeForCode('SLIP_PENDING')).toMatchObject({
      kind: 'alert',
      title: 'สลิปยังไม่พร้อม — รอ 5 นาทีแล้วสแกนใหม่',
      primaryLabel: 'สแกนใหม่',
      secondaryLabel: 'กลับไปที่โต๊ะ',
    });
    expect(slipOutcomeForCode('SLIP_ALREADY_USED').title).toBe('สลิปนี้ใช้แล้ว');
    expect(slipOutcomeForCode('SLIP_WRONG_RECEIVER').title).toBe('โอนเข้าบัญชีอื่น');
    expect(slipOutcomeForCode('SLIP_AMOUNT_SHORT').title).toBe('ยอดในสลิปน้อยกว่าบิล');
    expect(slipOutcomeForCode('SLIP_RECEIVER_UNCLEAR').title).toBe('ตรวจบัญชีรับไม่ชัด — ยืนยันที่ POS');
    expect(slipOutcomeForCode('SLIP_SERVICE_UNAVAILABLE').title).toBe('ตรวจสลิปไม่ได้ชั่วคราว — ยืนยันที่ POS');
    expect(slipOutcomeForCode('INVALID_STATE_TRANSITION').title).toBe('รายการนี้ชำระแล้วหรือถูกยกเลิก — ดูที่ POS');
    expect(slipOutcomeForCode('NOT_FOUND').title).toBe('รายการนี้ชำระแล้วหรือถูกยกเลิก — ดูที่ POS');
    expect(slipOutcomeForCode('FORBIDDEN')).toMatchObject({
      title: 'บัญชีนี้ไม่มีสิทธิ์รับชำระ',
      body: 'ต้องใช้สิทธิ์ เปิดบิลชำระเงิน (payments:create)',
    });
    expect(slipOutcomeForCode('UNKNOWN_ERROR')).toMatchObject({
      kind: 'alert',
      title: 'ตรวจสลิปไม่สำเร็จ ลองอีกครั้ง',
    });
  });

  it('no source file in app/mobile/src calls mark-paid or /cancel', () => {
    const srcRoot = join(__dirname, '../../..');
    for (const file of collectSourceFiles(srcRoot)) {
      const content = readFileSync(file, 'utf8');
      expect(content).not.toMatch(/mark-paid|\/cancel/);
    }
  });
});
