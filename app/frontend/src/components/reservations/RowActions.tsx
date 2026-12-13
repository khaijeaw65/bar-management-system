"use client";

import type { Reservation, TableSummary } from "@bar/contracts";
import { Button } from "@heroui/react";
import { ChevronDown, Ellipsis, UserCheck } from "lucide-react";
import type { BookingActions } from "@/hooks/useBookingActions";
import { formatInstantClock } from "@/lib/utils/business-date";
import { warningOf } from "@/lib/reservations/warning";
import { cn } from "@/lib/utils/cn";
import { ActionMenu } from "./ActionMenu";
import { RequestAction } from "./RequestAction";
import { ResolveActions } from "./ResolveActions";

const EXTEND = [15, 30, 60] as const;

interface RowActionsProps {
  row: Reservation;
  now: number;
  tables: TableSummary[];
  actions: BookingActions;
  align?: "end" | "start";
}

function arriveSeats(row: Reservation, tables: TableSummary[]) {
  return row.scope === "whole_bar" ? tables.map((seat) => ({ id: seat.id, label: seat.label })) : row.seats;
}

// P-5: booked seat rows [ลูกค้ามาแล้ว] · [ขยายเวลา ▾] · [⋯]; late swaps the variants; booked whole bar arrive only;
// requests their confirm action (BRIEF-129 P-2); cancelled rows with paid money their resolve actions (BRIEF-136 P-7).
export function RowActions({ row, now, tables, actions, align = "end" }: Readonly<RowActionsProps>) {
  if (row.status === "requested") return <RequestAction row={row} actions={actions} align={align} />;
  if (row.status === "cancelled") return <ResolveActions row={row} actions={actions} align={align} />;
  if (row.status !== "booked") return null;
  const late = warningOf(row, now) === "late";
  const from = Date.parse(row.releaseAt ?? row.startsAt);
  const arrive = (
    <Button
      size="sm"
      variant={late ? "secondary" : "primary"}
      isDisabled={actions.busy || arriveSeats(row, tables).length === 0}
      onPress={() => actions.startArrive(row, arriveSeats(row, tables))}
    >
      <UserCheck aria-hidden size={16} />
      ลูกค้ามาแล้ว
    </Button>
  );
  if (row.scope === "whole_bar") return <div className={cn("flex flex-wrap gap-1.5", align === "end" && "justify-end")}>{arrive}</div>;

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", align === "end" && "justify-end")}>
      {arrive}
      <ActionMenu
        title="ขยายเวลา"
        variant={late ? "primary" : "secondary"}
        trigger={<>ขยายเวลา<ChevronDown aria-hidden size={16} /></>}
        items={EXTEND.map((minutes) => ({ id: String(minutes), label: `+${minutes} นาที`, hint: `ถึง ${formatInstantClock(new Date(from + minutes * 60_000).toISOString())}` }))}
        onAction={(id) => {
          const minutes = EXTEND.find((entry) => String(entry) === id);
          if (minutes) actions.extend(row, minutes);
        }}
      />
      <ActionMenu
        title="เพิ่มเติม"
        variant="ghost"
        iconOnly
        triggerLabel={`เพิ่มเติม ${row.guestName} (แก้ไข · ยกเลิก)`}
        trigger={<Ellipsis aria-hidden size={18} />}
        items={[{ id: "edit", label: "แก้ไขการจอง" }, { id: "cancel", label: "ยกเลิกการจอง", danger: true }]}
        onAction={(id) => (id === "edit" ? actions.startEdit(row) : actions.startCancel(row))}
      />
    </div>
  );
}
