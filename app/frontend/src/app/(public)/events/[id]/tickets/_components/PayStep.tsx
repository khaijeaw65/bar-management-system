"use client";

import type { PublicVenue, TicketHold } from "@bar/contracts";
import { Button } from "@heroui/react";
import { useCountdown } from "../_hooks/useCountdown";
import { useTicketSlip } from "../_hooks/useTicketSlip";
import type { Countdown } from "../_lib/countdown";
import type { RefusalNotice } from "../_lib/ticket-refusal";
import { NoticeAlert } from "./NoticeAlert";
import { PayCard } from "./PayCard";
import { SlipDrop } from "./SlipDrop";
import { VenueContact } from "./VenueContact";

const TIMER_NOTICE: Record<Countdown["phase"], RefusalNotice | null> = {
  open: null,
  near: {
    status: "warning",
    title: "เหลือเวลาไม่ถึง 2 นาที",
    body: "ชำระแล้วส่งสลิปเลย — หมดเวลาแล้วยังส่งได้ถ้ายังมีที่",
  },
  expired: {
    status: "warning",
    title: "หมดเวลาถือที่แล้ว",
    body: "ยังโอนและส่งสลิปได้ — ถ้ายังมีที่ว่าง ระบบออกตั๋วให้ ถ้าเต็ม ร้านจะคืนเงิน",
  },
};

interface PayStepProps {
  hold: TicketHold;
  venue: PublicVenue | null;
  /** Drops the kept hold and shows the buy form again. */
  onRestart: () => void;
}

export function PayStep({ hold, venue, onRestart }: Readonly<PayStepProps>) {
  const timer = useCountdown(hold.expiresAt);
  const slip = useTicketSlip(hold, onRestart);
  const notice = slip.notice ?? TIMER_NOTICE[timer.phase];
  return (
    <>
      {notice ? (
        <NoticeAlert notice={notice}>
          {slip.notice?.contact && venue ? <VenueContact lineOaUrl={venue.lineOaUrl} phone={venue.phone} /> : null}
        </NoticeAlert>
      ) : null}
      <PayCard hold={hold} timer={timer} ended={slip.notice?.ended ?? false}>
        <SlipDrop busy={slip.busy} onPick={slip.pick} />
      </PayCard>
      <Button variant="ghost" size="sm" className="w-fit self-center text-text-accent underline" onPress={onRestart}>
        เริ่มใหม่
      </Button>
    </>
  );
}
