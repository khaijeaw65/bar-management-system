"use client";

import type { Reservation } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Check, PartyPopper } from "lucide-react";
import type { BookingActions } from "@/hooks/useBookingActions";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { cn } from "@/lib/utils/cn";

interface RequestActionProps {
  row: Reservation;
  actions: BookingActions;
  align: "end" | "start";
}

// BRIEF-129 P-2: a seat request → [ยืนยัน] for reservation:write (the page's own gate); a whole-bar request →
// [ยืนยันเหมาร้าน] only for event:manage (the fee is the owner's decision, R14). Decline lives in the dialogs.
export function RequestAction({ row, actions, align }: Readonly<RequestActionProps>) {
  const { can } = usePermissions();
  if (row.scope === "whole_bar" && !can("event:manage")) return null;
  const wholeBar = row.scope === "whole_bar";
  return (
    <div className={cn("flex flex-wrap gap-1.5", align === "end" && "justify-end")}>
      <Button size="sm" onPress={() => (wholeBar ? actions.startWholeBar(row) : actions.startConfirm(row))}>
        {wholeBar ? <PartyPopper aria-hidden size={16} /> : <Check aria-hidden size={16} />}
        {wholeBar ? "ยืนยันเหมาร้าน" : "ยืนยัน"}
      </Button>
    </div>
  );
}
