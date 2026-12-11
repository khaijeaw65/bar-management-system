import type { LossReason } from "@bar/contracts";

// CD-17 REASONS (Screen.dc.html:543, L-002): one list for both drawers. Outside the radios `other` reads "อื่น ๆ"
// (Field, brief check, Rev 4).
export const REASON_LABELS: Record<LossReason, string> = {
  spill: "แตก / หก",
  expired: "หมดอายุ / เสีย",
  internal_use: "ใช้ภายใน / ชิม",
  other: "อื่น ๆ",
};

export const REASON_RADIOS: ReadonlyArray<{ value: LossReason; label: string }> = [
  { value: "spill", label: REASON_LABELS.spill },
  { value: "expired", label: REASON_LABELS.expired },
  { value: "internal_use", label: REASON_LABELS.internal_use },
  { value: "other", label: "อื่น ๆ (ต้องใส่หมายเหตุ)" },
];
