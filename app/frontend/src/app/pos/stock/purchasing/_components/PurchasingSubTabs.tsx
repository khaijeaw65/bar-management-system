"use client";

import { Tabs } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useIsPhone } from "../../_hooks/useIsPhone";

export type PurchasingTab = "reorder" | "orders" | "receipts" | "suppliers";

const TABS: ReadonlyArray<{ id: PurchasingTab; label: string; short: string }> = [
  { id: "reorder", label: "ต้องสั่ง", short: "ต้องสั่ง" },
  { id: "orders", label: "ใบสั่งซื้อ", short: "PO" },
  { id: "receipts", label: "รับของ / ใบเสร็จ", short: "ใบเสร็จ" },
  { id: "suppliers", label: "ผู้ขาย", short: "ผู้ขาย" },
];

const isTab = (key: unknown): key is PurchasingTab => TABS.some((tab) => tab.id === key);

// P-7: the board's segmented row (Screen.dc.html:78, :583); short labels at 390, no count on ต้องสั่ง.
export function PurchasingSubTabs({ current }: Readonly<{ current: PurchasingTab }>) {
  const router = useRouter();
  const phone = useIsPhone();

  return (
    <Tabs
      selectedKey={current}
      variant="secondary"
      onSelectionChange={(key) => {
        if (isTab(key)) router.push(`/pos/stock/purchasing/${key}`);
      }}
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label="จัดซื้อ">
          {TABS.map((tab) => (
            <Tabs.Tab key={tab.id} id={tab.id}>
              {phone ? tab.short : tab.label}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}
