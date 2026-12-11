"use client";

import { Tabs } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useIsPhone } from "../_hooks/useIsPhone";

type StockTab = "items" | "loss";

const HREF = { items: "/pos/stock", loss: "/pos/stock/loss" } as const satisfies Record<StockTab, string>;

// BRIEF-106 P-2: the manager's stock tabs (no จัดซื้อ yet); shorter labels on a phone. The bar layout has no tabs.
export function StockTabs({ current }: Readonly<{ current: StockTab }>) {
  const router = useRouter();
  const phone = useIsPhone();

  return (
    <Tabs
      selectedKey={current}
      onSelectionChange={(key) => {
        if (key === "items" || key === "loss") router.push(HREF[key]);
      }}
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label="สต็อก">
          <Tabs.Tab id="items">
            {phone ? "รายการ" : "รายการสต็อก"}
            <Tabs.Indicator />
          </Tabs.Tab>
          <Tabs.Tab id="loss">
            {phone ? "นับ / ของหาย" : "นับสต็อก / ของหาย"}
            <Tabs.Indicator />
          </Tabs.Tab>
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}
