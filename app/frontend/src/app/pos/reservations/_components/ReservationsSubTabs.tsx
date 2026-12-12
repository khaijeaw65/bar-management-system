"use client";

import { Tabs } from "@heroui/react";

// P-1: one tab until การจอง (W4) and ตรวจตั๋ว (T⑥) have pages.
export function ReservationsSubTabs() {
  return (
    <Tabs selectedKey="events" variant="secondary" className="w-fit">
      <Tabs.ListContainer>
        <Tabs.List aria-label="การจอง">
          <Tabs.Tab id="events">
            อีเวนต์
            <Tabs.Indicator />
          </Tabs.Tab>
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}
