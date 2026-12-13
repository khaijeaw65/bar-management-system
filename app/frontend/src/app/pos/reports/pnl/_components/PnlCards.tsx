import type { Pnl } from "@bar/contracts";
import { summaryCards } from "../_lib/cards";
import { DeltaText } from "./DeltaText";

// ui.md Behaviour 1: 4 columns at 1280, 2×2 at 1024, a list at 390; figures never wrap.
export function PnlCards({ pnl }: Readonly<{ pnl: Pnl }>) {
  return (
    <ul aria-label="ตัวเลขประกอบ" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {summaryCards(pnl).map((card) => (
        <li key={card.label} className="flex min-w-0 flex-col gap-1 rounded-card border border-line-hairline bg-surface-card p-4">
          <span className="text-small text-text-muted">{card.label}</span>
          <span className="text-title whitespace-nowrap tabular-nums">{card.value}</span>
          <DeltaText delta={card.note} className="text-small" />
        </li>
      ))}
    </ul>
  );
}
