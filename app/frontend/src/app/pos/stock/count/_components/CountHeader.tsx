import type { StockCountDraft } from "@bar/contracts";
import { formatShortDate } from "@/lib/utils/business-date";
import { StockBadge } from "../../_components/StockBadge";

interface CountHeaderProps {
  today: string;
  filled: number;
  rows: number;
  draft: StockCountDraft | null;
  savedAt: string | null;
}

function hintOf(draft: StockCountDraft | null, savedAt: string | null): string {
  if (savedAt !== null) return `บันทึกร่างแล้ว ${savedAt} · ทำต่อภายหลังได้`;
  if (draft === null) return "เริ่มรอบใหม่";
  return `ร่างของ ${draft.countedBy.displayName === null ? "—" : draft.countedBy.displayName} · ทำต่อภายหลังได้`;
}

// P-6: the round's title, the progress Badge and where the draft stands.
export function CountHeader({ today, filled, rows, draft, savedAt }: Readonly<CountHeaderProps>) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <h2 className="text-subhead">นับสต็อก · รอบ {formatShortDate(today)}</h2>
      <StockBadge tone={filled === rows ? "success" : "neutral"} label={`กรอกแล้ว ${filled} / ${rows}`} />
      <span className="text-small text-text-muted">{hintOf(draft, savedAt)}</span>
    </div>
  );
}
