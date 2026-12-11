import type { InventoryUnit } from '@bar/contracts';
import { multiplyTrimmed, trimDecimal } from './decimal-text.js';

export interface IPoMessageLineInput {
  itemName: string;
  unit: InventoryUnit;
  containerName: string | null;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
  qtyPurchaseUnits: string;
}

export interface IPoMessageInput {
  contactName: string | null;
  venueName: string;
  poNo: string;
  sentAt: Date;
  lines: readonly IPoMessageLineInput[];
  note: string | null;
  senderDisplayName: string;
}

const UNIT_LABELS: Record<InventoryUnit, string> = {
  ml: 'ml',
  piece: 'ชิ้น',
  portion: 'ที่',
};

const BANGKOK_DATE = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Bangkok',
});

function formatLine(line: IPoMessageLineInput): string {
  const qty = trimDecimal(line.qtyPurchaseUnits);
  const unitLabel = line.containerName ?? UNIT_LABELS[line.unit];
  if (line.purchaseUnit !== null && line.unitsPerPurchase !== null) {
    const total = multiplyTrimmed(line.qtyPurchaseUnits, line.unitsPerPurchase);
    return `• ${line.itemName} — ${qty} ${line.purchaseUnit} (${total} ${unitLabel})`;
  }
  return `• ${line.itemName} — ${qty} ${unitLabel}`;
}

export function buildPoMessage(input: IPoMessageInput): string {
  const greeting = input.contactName ? `สวัสดีครับ คุณ${input.contactName}` : 'สวัสดีครับ';
  const dateLabel = BANGKOK_DATE.format(input.sentAt);
  const lines = [
    greeting,
    `${input.venueName} ขอสั่งของครับ (${input.poNo} · ${dateLabel})`,
    ...input.lines.map(formatLine),
  ];
  if (input.note !== null) {
    lines.push(input.note);
  }
  lines.push(`ขอบคุณครับ — ${input.senderDisplayName}`);
  return lines.join('\n');
}
