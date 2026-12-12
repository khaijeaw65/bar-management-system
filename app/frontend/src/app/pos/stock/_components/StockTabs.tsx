"use client";

import { Tabs } from "@heroui/react";
import { useRouter } from "next/navigation";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { useIsPhone } from "../_hooks/useIsPhone";

type StockTab = "items" | "loss" | "buy";

const HREF = { items: "/pos/stock", loss: "/pos/stock/loss", buy: "/pos/stock/purchasing/orders" } as const satisfies Record<StockTab, string>;

const isTab = (key: unknown): key is StockTab => key === "items" || key === "loss" || key === "buy";

// BRIEF-106 P-2: the manager's stock tabs; shorter labels on a phone. The bar layout has no tabs.
// BRIEF-107 P-1: จัดซื้อ (same label at 390) only for purchasing:manage.
export function StockTabs({ current }: Readonly<{ current: StockTab }>) {
  const router = useRouter();
  const phone = useIsPhone();
  const { can } = usePermissions();

  return (
    <Tabs
      selectedKey={current}
      onSelectionChange={(key) => {
        if (isTab(key)) router.push(HREF[key]);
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
          {can("purchasing:manage") ? (
            <Tabs.Tab id="buy">
              จัดซื้อ
              <Tabs.Indicator />
            </Tabs.Tab>
          ) : null}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}
