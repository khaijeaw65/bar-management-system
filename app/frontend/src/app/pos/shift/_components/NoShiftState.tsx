"use client";

import { Button, buttonVariants } from "@heroui/react";
import { ArrowRight, Clock, History, Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useOpenShift } from "../_hooks/useOpenShift";
import { elapsedSince, shiftClock } from "../_lib/shift-format";
import { OpenShiftDialog } from "./OpenShiftDialog";

// open ·1 (no "กะล่าสุด" line, BRIEF-130 P-6; the history link since BRIEF-133 P-6) and ·4 SHIFT_ALREADY_OPEN (AC 3–5).
export function NoShiftState({ now }: Readonly<{ now: number }>) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const opening = useOpenShift(() => setDialogOpen(false));
  const { conflict } = opening;

  const title = conflict ? "มีกะเปิดอยู่แล้ว" : "ยังไม่มีกะที่เปิดอยู่";
  const text = conflict
    ? `กะ ${shiftClock(conflict)} เปิดโดย ${conflict.openedByName} · เปิดอยู่ ${elapsedSince(conflict.openedAt, now)}`
    : "เปิดกะเพื่อให้ระบบรวมเงินแยกตามช่องทางและรวบรวมโอนที่ยืนยันเอง — ปิดกะแล้วเจ้าของดูสรุปได้จากโทรศัพท์";

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-3.5 px-2 py-8 text-center">
      <div className="flex size-18 items-center justify-center rounded-full border border-line bg-surface-raised text-text-muted">
        <Clock aria-hidden size={32} strokeWidth={1.75} />
      </div>
      <h1 className="text-heading">{title}</h1>
      <p className="max-w-120 text-body-md text-text-muted">{text}</p>
      {conflict ? (
        <Button onPress={() => void opening.goToOpenShift()}>
          <ArrowRight aria-hidden size={16} />
          ไปที่กะที่เปิดอยู่
        </Button>
      ) : (
        <Button onPress={() => setDialogOpen(true)}>
          <Play aria-hidden size={16} />
          เปิดกะ
        </Button>
      )}
      {conflict ? (
        <span className="text-small text-text-faint">มีกะเปิดได้ครั้งละหนึ่งกะ</span>
      ) : (
        // A link, not a button: BRIEF-130's locked spec asserts no "ดูประวัติกะ" button (BRIEF-133 P-6).
        <Link href="/pos/reports/shifts" className={buttonVariants({ variant: "secondary" })}>
          <History aria-hidden size={16} />
          ดูประวัติกะ
        </Link>
      )}
      {dialogOpen ? (
        <OpenShiftDialog now={now} isPending={opening.isPending} onOpen={opening.open} onClose={() => setDialogOpen(false)} />
      ) : null}
    </section>
  );
}
