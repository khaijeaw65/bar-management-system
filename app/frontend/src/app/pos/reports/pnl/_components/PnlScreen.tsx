"use client";

import { buttonVariants } from "@heroui/react";
import { ChartColumn } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { LoadError } from "@/components/ui/LoadError";
import { cn } from "@/lib/utils/cn";
import { usePeriod } from "../_hooks/usePeriod";
import { usePnl } from "../_hooks/usePnlQueries";
import { isEmpty } from "../_lib/pnl-view";
import { periodQuery, type PeriodChoice } from "../_lib/period";
import { PeriodBar } from "./PeriodBar";
import { PnlHead } from "./PnlHead";
import { PnlNotices } from "./PnlNotices";
import { PnlReport } from "./PnlReport";
import { emptyCopy, PnlEmpty, PnlSkeleton } from "./PnlStates";

const ITEMS_LINK = cn(buttonVariants({ variant: "secondary" }), "hidden md:inline-flex");

// AC 1–5, 8 — กำไรขาดทุน (CD-22 pnl·1–14, phone · 390).
export function PnlScreen() {
  const { today, choice, time, setChoice } = usePeriod();
  return (
    <>
      <PnlHead title="กำไรขาดทุน (P&L)" />
      {today && choice ? (
        <>
          <PeriodBar choice={choice} today={today} time={time} onChange={setChoice} action={<ItemsLink choice={choice} />} />
          <PnlBody choice={choice} today={today} time={time} />
        </>
      ) : (
        <PnlSkeleton label="กำลังโหลด P&L" />
      )}
    </>
  );
}

function ItemsLink({ choice }: Readonly<{ choice: PeriodChoice }>) {
  return (
    <Link href={`/pos/reports/pnl/items?${periodQuery(choice)}` as Route} className={ITEMS_LINK}>
      <ChartColumn aria-hidden size={16} />
      ดูกำไรต่อเมนู
    </Link>
  );
}

// AC 4: loading · error · empty · the report.
function PnlBody({ choice, today, time }: Readonly<{ choice: PeriodChoice; today: string; time: string }>) {
  const query = usePnl(choice);
  if (query.isError) {
    return <LoadError title="โหลด P&L ไม่สำเร็จ" description="ตรวจการเชื่อมต่อแล้วลองอีกครั้ง" onRetry={() => void query.refetch()} />;
  }
  if (!query.data) return <PnlSkeleton label="กำลังโหลด P&L" />;
  if (isEmpty(query.data.current)) return <PnlEmpty icon={ChartColumn} {...emptyCopy(choice.period)} />;
  return (
    <>
      <PnlNotices pnl={query.data} choice={choice} today={today} time={time} />
      <PnlReport pnl={query.data} time={time} />
    </>
  );
}
