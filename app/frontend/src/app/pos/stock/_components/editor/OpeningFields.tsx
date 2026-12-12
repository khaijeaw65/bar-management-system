"use client";

import { UNIT_WORDS } from "@/lib/stock/quantity";
import type { StockDraft, StockErrors } from "../../_lib/draft";
import { AmountField } from "./AmountField";

// P-6 / P-7: opening = containers + the opened rest; cost per container (per base unit without one), required when > 0.
export function OpeningFields({
  draft,
  errors,
  onChange,
}: Readonly<{ draft: StockDraft; errors: StockErrors; onChange: (changes: Partial<StockDraft>) => void }>) {
  const unit = UNIT_WORDS[draft.unit];
  const container = draft.hasContainer ? draft.containerName.trim() || "ภาชนะ" : unit;

  return (
    <div className="flex flex-col gap-3">
      <span className="text-label text-text-body">ยอดยกมา — กรอกครั้งเดียวตอนสร้าง</span>
      <div className="grid grid-cols-2 gap-3">
        <AmountField
          ariaLabel="จำนวนภาชนะ"
          value={draft.openingContainers}
          suffix={container}
          error={errors.openingQty}
          onChange={(openingContainers) => onChange({ openingContainers })}
        />
        {draft.hasContainer ? (
          <AmountField ariaLabel="เศษที่เปิดแล้ว" value={draft.openingRest} suffix={unit} onChange={(openingRest) => onChange({ openingRest })} />
        ) : null}
      </div>
      <AmountField
        label={draft.hasContainer ? "ต้นทุนต่อภาชนะ" : `ต้นทุนต่อ ${unit}`}
        value={draft.openingCost}
        suffix="฿"
        placeholder="0.00"
        error={errors.openingUnitCost}
        onChange={(openingCost) => onChange({ openingCost })}
      />
      <span className="text-small text-text-muted">ใช้เริ่มต้นทุนเฉลี่ย · หลังสร้างแล้ว ยอดเปลี่ยนได้ทาง รับของ หรือ นับสต็อก เท่านั้น</span>
    </div>
  );
}
