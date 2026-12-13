import type { Pnl } from "@bar/contracts";
import { delta, headline, heroLabel, spanText, thb0 } from "../_lib/pnl-view";
import { DeltaText } from "./DeltaText";

// AC 1–2: net profit, or gross profit on the day view, against the span before (P-10).
export function PnlHero({ pnl, time }: Readonly<{ pnl: Pnl; time: string }>) {
  const value = headline(pnl.current);
  const before = headline(pnl.previous);
  const change = delta(value, before);
  return (
    <section aria-label="ตัวเลขหลัก" className="flex min-w-0 flex-col gap-1 rounded-card border border-line bg-surface-card p-4">
      <span className="text-small text-text-muted">{heroLabel(pnl, time)}</span>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <b className="text-display whitespace-nowrap tabular-nums">{thb0(value)}</b>
        <DeltaText delta={change} className="text-body-strong">{`${change.text} vs ${spanText(pnl)} ${thb0(before)}`}</DeltaText>
      </div>
      <span className="text-small text-text-faint">
        {pnl.period === "day"
          ? "รายได้ − ต้นทุนขาย − คอมพ์ − ของเสีย · ไม่มีกำไรสุทธิรายวัน"
          : "กำไรขั้นต้น + รายได้อื่น − ค่าใช้จ่ายตามหมวด"}
      </span>
    </section>
  );
}
