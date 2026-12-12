"use client";

import { Tabs } from "@heroui/react";

// P-2: the board's sub-tab row, only ของหาย for now (ยังมีของ, นับสต็อก, ประวัติ come with ⑧b / ⑧c).
export function LossSubTabs() {
  return (
    <Tabs selectedKey="loss" variant="secondary">
      <Tabs.ListContainer>
        <Tabs.List aria-label="นับสต็อก / ของหาย">
          <Tabs.Tab id="loss">
            ของหาย
            <Tabs.Indicator />
          </Tabs.Tab>
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}
