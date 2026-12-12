import { buildPoMessage } from './po-message.js';

describe('buildPoMessage', () => {
  it('builds the full AC 10 message with contactName, note, and both line forms', () => {
    const message = buildPoMessage({
      contactName: 'เอ็ม',
      venueName: 'เดอะ ลอฟท์ บาร์',
      poNo: 'PO-0012',
      sentAt: new Date('2026-11-15T08:00:00.000Z'),
      lines: [
        {
          itemName: 'Soda',
          unit: 'piece',
          containerName: null,
          containerSize: null,
          purchaseUnit: null,
          unitsPerPurchase: null,
          qtyPurchaseUnits: '24.000',
        },
        {
          itemName: 'Jim Beam',
          unit: 'ml',
          containerName: 'ขวด',
          containerSize: '700.000',
          purchaseUnit: 'ลัง',
          unitsPerPurchase: '8400.000',
          qtyPurchaseUnits: '2.000',
        },
      ],
      note: 'ขอให้ส่งภายใน อังคาร 18 พ.ย. ก่อน 16:00 นะครับ',
      senderDisplayName: 'Beam',
    });

    expect(message).toBe(
      [
        'สวัสดีครับ คุณเอ็ม',
        'เดอะ ลอฟท์ บาร์ ขอสั่งของครับ (PO-0012 · 15 พ.ย.)',
        '• Soda — 24 ชิ้น',
        '• Jim Beam — 2 ลัง (24 ขวด)',
        'ขอให้ส่งภายใน อังคาร 18 พ.ย. ก่อน 16:00 นะครับ',
        'ขอบคุณครับ — Beam',
      ].join('\n'),
    );
  });

  it('handles null contactName, null note, all unit labels, trailing-zero trimming, PO-10000, and Bangkok date rollover', () => {
    const message = buildPoMessage({
      contactName: null,
      venueName: 'เดอะ ลอฟท์ บาร์',
      poNo: 'PO-10000',
      sentAt: new Date('2026-11-15T18:00:00.000Z'),
      lines: [
        {
          itemName: 'Lime Juice',
          unit: 'ml',
          containerName: null,
          containerSize: null,
          purchaseUnit: 'แกลลอน',
          unitsPerPurchase: '1000.000',
          qtyPurchaseUnits: '1.500',
        },
        {
          itemName: 'Ice',
          unit: 'piece',
          containerName: 'ถุง',
          containerSize: '1.000',
          purchaseUnit: null,
          unitsPerPurchase: null,
          qtyPurchaseUnits: '1000.000',
        },
        {
          itemName: 'Fries',
          unit: 'portion',
          containerName: null,
          containerSize: null,
          purchaseUnit: null,
          unitsPerPurchase: null,
          qtyPurchaseUnits: '5.000',
        },
      ],
      note: null,
      senderDisplayName: 'Beam',
    });

    expect(message).toBe(
      [
        'สวัสดีครับ',
        'เดอะ ลอฟท์ บาร์ ขอสั่งของครับ (PO-10000 · 16 พ.ย.)',
        '• Lime Juice — 1.5 แกลลอน (1500 ml)',
        '• Ice — 1000 ถุง',
        '• Fries — 5 ที่',
        'ขอบคุณครับ — Beam',
      ].join('\n'),
    );
  });
});
