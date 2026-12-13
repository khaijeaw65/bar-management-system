"use client";

import type { PermissionCode } from "@bar/contracts";
import { Tabs } from "@heroui/react";
import { usePathname, useRouter } from "next/navigation";
import { usePermissions } from "@/lib/permissions/usePermissions";

type TabHref = "/pos/reservations" | "/pos/reservations/events" | "/pos/reservations/door";

const TABS: ReadonlyArray<{ id: string; label: string; href: TabHref; code: PermissionCode }> = [
  { id: "bookings", label: "การจอง", href: "/pos/reservations", code: "reservation:write" },
  { id: "events", label: "อีเวนต์", href: "/pos/reservations/events", code: "event:manage" },
  { id: "door", label: "ตรวจตั๋ว", href: "/pos/reservations/door", code: "ticket:check_in" },
];

/** The tab whose path the page is under; the bookings tab for the section's own page. */
const selectedTab = (pathname: string) =>
  TABS.findLast((tab) => pathname.startsWith(tab.href))?.id ?? "bookings";

// BRIEF-116 P-1: each tab shows only to people who may open it; selected by pathname. Client navigation keeps the page state.
export function ReservationsSubTabs() {
  const pathname = usePathname();
  const router = useRouter();
  const { can } = usePermissions();
  const tabs = TABS.filter((tab) => can(tab.code));
  const selected = selectedTab(pathname);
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
