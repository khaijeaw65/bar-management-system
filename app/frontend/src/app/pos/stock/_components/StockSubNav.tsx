"use client";

import { StockSubTabs, type StockSubTab } from "./StockSubTabs";
import { StockTabs } from "./StockTabs";

// P-3 / Q4: the stock tabs and the sub-tabs, rendered by every sub-tab screen and by its loading fallback.
export function StockSubNav({ current }: Readonly<{ current: StockSubTab }>) {
  return (
    <>
      <StockTabs current="loss" />
      <StockSubTabs current={current} />
    </>
  );
}
