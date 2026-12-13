"use client";

import type { Reservation } from "@bar/contracts";
import { Button } from "@heroui/react";
import type { BookingActions } from "@/hooks/useBookingActions";
import { resolveAction, resolveKinds } from "@/lib/reservations/payment";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { cn } from "@/lib/utils/cn";

// P-7: a cancelled booking's paid money, one [คืน / ริบ…] per kind, for event:manage only.
export function ResolveActions({ row, actions, align }: Readonly<{ row: Reservation; actions: BookingActions; align: "end" | "start" }>) {
  const { can } = usePermissions();
  const kinds = resolveKinds(row);
  if (!can("event:manage") || kinds.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", align === "end" && "justify-end")}>
      {kinds.map((kind) => (
        <Button key={kind} size="sm" variant="secondary" onPress={() => actions.startResolve(row, kind)}>
          {resolveAction(kind)}
        </Button>
      ))}
    </div>
  );
}
