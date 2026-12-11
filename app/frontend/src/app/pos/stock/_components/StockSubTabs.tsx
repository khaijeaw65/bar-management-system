"use client";

import { Tabs } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useStockOverrides } from "../_hooks/useStockOverrides";

export type StockSubTab = "loss" | "overrides" | "count" | "history";

const HREF = {
  loss: "/pos/stock/loss",
  overrides: "/pos/stock/overrides",
  count: "/pos/stock/count",
  history: "/pos/stock/history",
} as const satisfies Record<StockSubTab, string>;

const isSubTab = (key: unknown): key is StockSubTab => typeof key === "string" && key in HREF;

// P-3 (board Screen.dc.html:583-587): the four sub-tabs under นับสต็อก / ของหาย. "ยังมีของ (n)" counts the claims
// nobody has checked; while loading or with none it reads "ยังมีของ". At 390 the row scrolls sideways.
export function StockSubTabs({ current }: Readonly<{ current: StockSubTab }>) {
  const router = useRouter();
  const overrides = useStockOverrides();
  const unchecked = overrides.data ? overrides.data.items.filter((row) => row.checkedAt === null).length : 0;

  return (
    <Tabs
      selectedKey={current}
      variant="secondary"
      onSelectionChange={(key) => {
        if (isSubTab(key) && key !== current) router.push(HREF[key]);
      }}
    >
      <Tabs.ListContainer className="overflow-x-auto">
        <Tabs.List aria-label="นับสต็อก / ของหาย" className="w-max">
          <Tabs.Tab className="whitespace-nowrap" id="loss">
            ของหาย
            <Tabs.Indicator />
          </Tabs.Tab>
          <Tabs.Tab className="whitespace-nowrap" id="overrides">
            {unchecked > 0 ? `ยังมีของ (${unchecked})` : "ยังมีของ"}
            <Tabs.Indicator />
          </Tabs.Tab>
          <Tabs.Tab className="whitespace-nowrap" id="count">
            นับสต็อก
            <Tabs.Indicator />
          </Tabs.Tab>
          <Tabs.Tab className="whitespace-nowrap" id="history">
            ประวัติ
            <Tabs.Indicator />
          </Tabs.Tab>
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}
