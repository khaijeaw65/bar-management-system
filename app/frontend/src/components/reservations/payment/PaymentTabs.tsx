"use client";

import { Tabs } from "@heroui/react";
import type { PaymentTab } from "@/hooks/usePaymentSheet";

const TABS: ReadonlyArray<{ id: PaymentTab; label: string }> = [
  { id: "qr", label: "QR PromptPay" },
  { id: "slip", label: "ตรวจสลิป" },
  { id: "record", label: "บันทึกเอง" },
];

// P-3: QR first; the three fit a 390 bottom sheet (pos390 ·6).
export function PaymentTabs({ value, onChange }: Readonly<{ value: PaymentTab; onChange: (tab: PaymentTab) => void }>) {
  return (
    <Tabs
      selectedKey={value}
      onSelectionChange={(key) => {
        const tab = TABS.find((entry) => entry.id === key);
        if (tab) onChange(tab.id);
      }}
      variant="secondary"
      className="w-full"
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label="วิธีรับเงิน" className="w-full">
          {TABS.map((tab) => (
            <Tabs.Tab key={tab.id} id={tab.id} className="flex-1 whitespace-nowrap">
              {tab.label}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}
