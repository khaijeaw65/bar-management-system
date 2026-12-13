"use client";

import { BookOpen } from "lucide-react";
import { LoadError } from "@/components/ui/LoadError";
import { PeriodBar } from "../../_components/PeriodBar";
import { PnlHead } from "../../_components/PnlHead";
import { PnlEmpty, PnlSkeleton } from "../../_components/PnlStates";
import { usePeriod } from "../../_hooks/usePeriod";
import { usePnlItems } from "../../_hooks/usePnlQueries";
import { spanName, type PeriodChoice } from "../../_lib/period";
import { ItemsReport } from "./ItemsReport";

const LOADING = "กำลังโหลดกำไรต่อเมนู";

// AC 6 — กำไรต่อเมนู (CD-22 items·1–8, phone · 390).
export function ItemsScreen() {
  const { today, choice, time, setChoice } = usePeriod();
  return (
    <>
      <PnlHead title="กำไรต่อเมนู" />
      {today && choice ? (
        <>
          <PeriodBar choice={choice} today={today} time={time} onChange={setChoice} />
          <ItemsBody choice={choice} span={spanName(choice, today, time)} />
        </>
      ) : (
        <PnlSkeleton label={LOADING} />
      )}
    </>
  );
}

function ItemsBody({ choice, span }: Readonly<{ choice: PeriodChoice; span: string }>) {
  const query = usePnlItems(choice);
  if (query.isError) {
    return <LoadError title="โหลด P&L ไม่สำเร็จ" description="ตรวจการเชื่อมต่อแล้วลองอีกครั้ง" onRetry={() => void query.refetch()} />;
  }
  if (!query.data) return <PnlSkeleton label={LOADING} />;
  if (query.data.length === 0) {
    return <PnlEmpty icon={BookOpen} title="ไม่มีเมนูที่ขายในช่วงนี้" body="เลือกช่วงอื่น หรือดูหน้า P&L" />;
  }
  return <ItemsReport items={query.data} span={span} />;
}
