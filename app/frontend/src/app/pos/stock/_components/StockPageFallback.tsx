import { StockSkeleton } from "./StockStates";
import { StockSubNav } from "./StockSubNav";
import type { StockSubTab } from "./StockSubTabs";

// BRIEF-108 P-3 / Q4 (BRIEF-106 audit risk #2): a sub-tab page's Suspense fallback keeps the tabs above its skeleton.
export function StockPageFallback({ current, label }: Readonly<{ current: StockSubTab; label: string }>) {
  return (
    <div className="flex flex-col gap-4">
      <StockSubNav current={current} />
      <StockSkeleton label={label} />
    </div>
  );
}
