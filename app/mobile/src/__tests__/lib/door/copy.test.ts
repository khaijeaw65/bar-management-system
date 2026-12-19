import type { TicketCheckInResult } from '@bar/contracts';
import { ApiError } from '../../../lib/api/client';
import { checkInCard, failureCard } from '../../../lib/door/copy';

const result: TicketCheckInResult = {
  shortCode: 'A2B3C4',
  buyerName: 'คุณบี',
  position: 1,
  holdQty: 2,
  checkedInAt: '2026-12-12T13:14:00.000Z',
  otherUnused: ['K7Q2MD'],
};

describe('door result copy (BRIEF-148 P-6)', () => {
  it('valid: one other unused ticket', () => {
    expect(checkInCard(result, 'Vinyl Night vol.3')).toMatchObject({
      tone: 'success',
      badge: 'ใช้ได้',
      code: 'A2B3C4',
      sub: 'คุณบี · ใบที่ 1 / 2',
      body: 'เช็กอินแล้ว 20:14 · Vinyl Night vol.3 · อีก 1 ใบยังไม่เข้า',
      next: 'K7Q2MD',
    });
  });

  it('valid: no other unused ticket drops the last part and the next button', () => {
    const card = checkInCard({ ...result, position: 2, otherUnused: [] }, 'Vinyl Night vol.3');
    expect(card.body).toBe('เช็กอินแล้ว 20:14 · Vinyl Night vol.3');
    expect(card.next).toBeUndefined();
  });

  it('used: with and without the staff name', () => {
    const used = (name: string | null) =>
      failureCard(new ApiError(409, 'TICKET_USED', 'used', { checkedInAt: '2026-12-12T13:14:00.000Z', checkedInByName: name }), 'A2B3C4', 'Vinyl Night vol.3');
    expect(used('แนน')).toMatchObject({
      badge: 'ใช้แล้ว',
      title: 'ตั๋วนี้เข้างานไปแล้ว',
      body: 'เช็กอิน 20:14 โดย แนน — ถ้าลูกค้ายืนยันว่ายังไม่เข้า ให้เรียกผู้จัดการ',
    });
    expect(used(null).body).toBe('เช็กอิน 20:14 — ถ้าลูกค้ายืนยันว่ายังไม่เข้า ให้เรียกผู้จัดการ');
  });

  it('wrong event, not found and any other error', () => {
    expect(
      failureCard(new ApiError(409, 'TICKET_WRONG_EVENT', 'x', { eventTitle: 'Vinyl Night vol.2', startsAt: '2026-11-14T13:00:00.000Z' }), 'P4X9TA', 'Vinyl Night vol.3'),
    ).toMatchObject({ badge: 'ผิดงาน', title: 'ตั๋วของงานอื่น', body: 'Vinyl Night vol.2 · ส. 14 พ.ย. 2569 — ใช้คืนนี้ไม่ได้' });
    expect(failureCard(new ApiError(404, 'TICKET_NOT_FOUND', 'x'), 'K7Q2NX', 'Vinyl Night vol.3')).toMatchObject({
      badge: 'ไม่พบ',
      title: 'ไม่พบรหัสนี้',
      body: 'ตรวจตัวอักษรอีกครั้ง (รหัสไม่มี I, O, 0, 1) หรือกด พิมพ์รหัส',
    });
    expect(failureCard(new ApiError(0, 'NETWORK_ERROR', 'x'), 'A2B3C4', 'Vinyl Night vol.3')).toMatchObject({
      tone: 'danger',
      badge: 'ตรวจไม่สำเร็จ',
      code: 'A2B3C4',
      body: 'ลองอีกครั้ง',
    });
  });
});
