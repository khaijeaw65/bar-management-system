"use client";

import type { Reservation, ReservationPaymentKind } from "@bar/contracts";
import { Button } from "@heroui/react";
import { canCollect, collectLabel, moneyOf } from "@/lib/reservations/payment";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { cn } from "@/lib/utils/cn";
import { BADGE_TONES, BookingBadge, type BadgeTone } from "./BookingBadge";

export type OnCollect = (row: Reservation, kind: ReservationPaymentKind) => void;

interface MoneyBadgeProps {
  row: Reservation;
  kind: ReservationPaymentKind;
  text: string;
  tone: BadgeTone;
  /** Absent where the badge only informs. */
  onCollect?: OnCollect;
}

// BRIEF-136 P-2: pending money the person may collect is a button with the badge's own tone and text; else the badge.
export function MoneyBadge({ row, kind, text, tone, onCollect }: Readonly<MoneyBadgeProps>) {
  const { can } = usePermissions();
  const money = moneyOf(row, kind);
  if (!onCollect || money === null || !canCollect(row, kind, can)) return <BookingBadge tone={tone}>{text}</BookingBadge>;
  return (
    <Button
      size="sm"
      variant="ghost"
      aria-label={collectLabel(row, kind, money)}
      onPress={() => onCollect(row, kind)}
      className={cn("h-auto min-h-0 rounded-full px-2 py-0.5 text-label whitespace-nowrap underline decoration-dotted underline-offset-2", BADGE_TONES[tone])}
    >
      {text}
    </Button>
  );
}
