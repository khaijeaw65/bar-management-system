"use client";

import {
  Banknote,
  BookOpen,
  CalendarDays,
  ChartColumn,
  Clock,
  Grid2x2,
  Package,
  ReceiptText,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { usePendingRequestCount } from "@/hooks/useAccessRequests";
import { usePendingTicketCount } from "@/hooks/useTicketBoard";
import { VENUE_KEY } from "@/hooks/useVenueEvents";
import { getVenue } from "@/lib/api/venue";
import { canOpenPath } from "@/lib/permissions/pos-routes";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { cn } from "@/lib/utils/cn";

interface RailItem {
  key: string;
  label: string;
  icon: LucideIcon;
  href?:
    | "/pos/menu"
    | "/pos/orders"
    | "/pos/payment"
    | "/pos/reports"
    | "/pos/reservations"
    | "/pos/settings"
    | "/pos/shift"
    | "/pos/stock"
    | "/pos/tables";
}

const items: RailItem[] = [
  { key: "tables", label: "โต๊ะ", icon: Grid2x2, href: "/pos/tables" },
  { key: "orders", label: "ออเดอร์", icon: ReceiptText, href: "/pos/orders" },
  { key: "pay", label: "ชำระเงิน", icon: Banknote, href: "/pos/payment" },
  // BRIEF-116 P-1: lands on the bookings list (either reservation:write or event:manage shows it); not a start page.
  { key: "bookings", label: "การจอง", icon: CalendarDays, href: "/pos/reservations" },
  { key: "menu", label: "เมนู", icon: BookOpen, href: "/pos/menu" },
  // BRIEF-099 P-3: between เมนู and แขก, the board's rail icon; not a start page.
  { key: "stock", label: "สต็อก", icon: Package, href: "/pos/stock" },
  // BRIEF-130 P-2: right after สต็อก, shown only when the venue has shift close on; not a start page.
  { key: "shift", label: "กะ", icon: Clock, href: "/pos/shift" },
  { key: "guests", label: "แขก", icon: Users },
  { key: "reports", label: "รายงาน", icon: ChartColumn, href: "/pos/reports" },
  { key: "settings", label: "ตั้งค่า", icon: Settings, href: "/pos/settings" },
];

const itemClass = (active: boolean) =>
  cn(
    "flex size-16 flex-col items-center justify-center gap-0.5 rounded-btn text-label",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
    active ? "bg-accent-soft-strong text-text-accent" : "text-text-faint hover:bg-surface-hover",
  );

function isActive(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function withBadge(key: string, icon: ReactNode, pendingTickets: number, pendingAccess: number): ReactNode {
  if (key === "orders" && pendingTickets > 0) {
    return (
      <Badge.Anchor>
        {icon}
        <Badge color="danger" size="sm" aria-label={`รอรับ ${pendingTickets} ออเดอร์`}>
          {pendingTickets}
        </Badge>
      </Badge.Anchor>
    );
  }
  if (key === "settings" && pendingAccess > 0) {
    return (
      <Badge.Anchor>
        {icon}
        <Badge color="danger" size="sm" aria-label={`มีคำขอเข้าใช้งาน ${pendingAccess} คำขอ`} />
      </Badge.Anchor>
    );
  }
  return icon;
}

/** P-2: the venue is read only by a shift:manage holder, so nobody else sends GET /venue from the rail. */
function useShiftCloseEnabled(canManageShift: boolean): boolean {
  const venue = useQuery({ queryKey: VENUE_KEY, queryFn: getVenue, staleTime: 60_000, retry: false, enabled: canManageShift });
  return canManageShift && venue.data?.shiftCloseEnabled === true;
}

export function PosRail() {
  const pathname = usePathname();
  const pendingTickets = usePendingTicketCount();
  const pendingAccess = usePendingRequestCount();
  const { can } = usePermissions();
  const shiftShown = useShiftCloseEnabled(canOpenPath("/pos/shift", can));
  // Items without a page yet ("เร็ว ๆ นี้") follow the back-office tier until their pages exist.
  const shown = items.filter((item) => {
    if (item.key === "shift") return shiftShown;
    return item.href ? canOpenPath(item.href, can) : can("reports:read");
  });

  return (
    <div className="flex w-22 shrink-0 flex-col border-r border-line-hairline bg-bg-sunken">
      <div className="flex h-14 flex-col items-center justify-center border-b border-line-hairline text-small font-bold leading-none tracking-caps text-text-accent">
        <span>THE</span>
        <span>LOFT</span>
      </div>
      <nav aria-label="เมนูหลัก" className="flex flex-col items-center gap-0.5 py-2">
        {shown.map((item) => {
          const Icon = item.icon;
          const active = item.href !== undefined && isActive(item.href, pathname);
          const icon = <Icon size={24} strokeWidth={1.75} aria-hidden />;
          const body = (
            <>
              {withBadge(item.key, icon, pendingTickets, pendingAccess)}
              {item.label}
            </>
          );
          if (item.href === undefined) {
            return (
              <span key={item.key} aria-disabled="true" title="เร็ว ๆ นี้" className={itemClass(false)}>
                {body}
              </span>
            );
          }
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={itemClass(active)}
            >
              {body}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
