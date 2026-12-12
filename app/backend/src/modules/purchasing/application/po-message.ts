import type { InventoryUnit } from '@bar/contracts';
import { divideTrimmed, multiplyTrimmed, trimDecimal } from './decimal-text.js';

export interface IPoMessageLineInput {
  itemName: string;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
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
    return `• ${line.itemName} — ${qty} ${line.purchaseUnit} (${purchaseContents(line, line.unitsPerPurchase)})`;
  }
  return `• ${line.itemName} — ${qty} ${unitLabel}`;
}

/** DR-054 A: units_per_purchase is base units; shown in containers (÷ container_size) when the item has one. */
function purchaseContents(line: IPoMessageLineInput, unitsPerPurchase: string): string {
  const baseUnits = multiplyTrimmed(line.qtyPurchaseUnits, unitsPerPurchase);
  if (line.containerName === null || line.containerSize === null) return `${baseUnits} ${UNIT_LABELS[line.unit]}`;
  return `${divideTrimmed(baseUnits, line.containerSize)} ${line.containerName}`;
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
