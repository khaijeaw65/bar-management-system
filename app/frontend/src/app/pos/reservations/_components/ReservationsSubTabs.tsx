"use client";

import type { PermissionCode } from "@bar/contracts";
import { Tabs } from "@heroui/react";
import { usePathname, useRouter } from "next/navigation";
import { usePermissions } from "@/lib/permissions/usePermissions";

const TABS: ReadonlyArray<{ id: string; label: string; href: "/pos/reservations" | "/pos/reservations/events"; code: PermissionCode }> = [
  { id: "bookings", label: "การจอง", href: "/pos/reservations", code: "reservation:write" },
  { id: "events", label: "อีเวนต์", href: "/pos/reservations/events", code: "event:manage" },
];

// BRIEF-116 P-1: each tab shows only to people who may open it; selected by pathname. Client navigation keeps the page state.
export function ReservationsSubTabs() {
  const pathname = usePathname();
  const router = useRouter();
  const { can } = usePermissions();
  const tabs = TABS.filter((tab) => can(tab.code));
  const selected = pathname.startsWith("/pos/reservations/events") ? "events" : "bookings";
  if (tabs.length === 0) return null;

  return (
    <Tabs
      selectedKey={selected}
      onSelectionChange={(key) => {
        const tab = TABS.find((entry) => entry.id === key);
        if (tab && tab.id !== selected) router.push(tab.href);
      }}
      variant="secondary"
      className="w-fit"
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label="การจอง">
          {tabs.map((tab) => (
            <Tabs.Tab key={tab.id} id={tab.id} className="whitespace-nowrap">
              {tab.label}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}
