import type { TicketHold } from "@bar/contracts";
import { Chip } from "@heroui/react";
import type { ReactNode } from "react";
import { PromptPayQr } from "@/components/payment/PromptPayQr";
import { formatTHB } from "@/lib/utils/format";
import type { Countdown } from "../_lib/countdown";

const TONE = { open: "success", near: "warning", expired: "danger" } as const;

interface PayCardProps {
  hold: TicketHold;
  timer: Countdown;
  /** The hold is over (late slip, no seat): nothing left to pay. */
  ended: boolean;
  /** The slip drop, while the hold is open. */
  children: ReactNode;
}

/** Boards `isPay`: the timer, the amount-locked QR and the slip drop. */
export function PayCard({ hold, timer, ended, children }: Readonly<PayCardProps>) {
  const shown: Countdown = ended ? { phase: "expired", label: "หมดเวลาถือที่" } : timer;
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line-hairline bg-surface-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title text-text-body">ชำระเงิน · {hold.qty} ใบ</h2>
        <div role="timer">
          <Chip size="sm" variant="soft" color={TONE[shown.phase]} className="tabular-nums">
            {shown.label}
          </Chip>
        </div>
      </div>
      {ended ? null : (
        <>
          <QrBlock hold={hold} />
          {children}
          <p className="text-small text-text-muted">ถือที่ไว้ให้ 15 นาที · หมดเวลาแล้วยังส่งสลิปได้ ถ้ายังมีที่ว่าง</p>
        </>
      )}
    </section>
  );
}

function QrBlock({ hold }: Readonly<{ hold: TicketHold }>) {
  return (
    <div className="flex flex-col items-center gap-4 md:flex-row">
      <PromptPayQr payload={hold.qrPayload} />
      <div className="flex flex-col items-center gap-1.5 md:items-start">
        <p className="text-heading text-text-body tabular-nums">{formatTHB(hold.amount)}</p>
        <p className="text-small text-text-muted">PromptPay · ยอดล็อก ห้ามแก้จำนวน</p>
        <p className="text-small text-text-muted">บันทึกรูป QR แล้วสแกนจากแอปธนาคาร</p>
      </div>
    </div>
  );
}
