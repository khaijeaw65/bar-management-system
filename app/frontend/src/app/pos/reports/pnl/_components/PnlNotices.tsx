import type { Pnl } from "@bar/contracts";
import { Alert } from "@heroui/react";
import type { Route } from "next";
import Link from "next/link";
import { formatShortDate } from "@/lib/utils/business-date";
import { partialNote } from "../_lib/pnl-view";
import { periodQuery, type PeriodChoice } from "../_lib/period";

interface PnlNoticesProps {
  pnl: Pnl;
  choice: PeriodChoice;
  today: string;
  time: string;
}

// AC 2–3 · P-9 · P-10: the running-period note and alert, and the lines-without-cost warning.
export function PnlNotices({ pnl, choice, today, time }: Readonly<PnlNoticesProps>) {
  const note = partialNote(pnl, time);
  const missing = pnl.current.linesWithoutCost;
  return (
    <>
      {note ? <p className="text-small text-text-muted">{note}</p> : null}
      {pnl.partial && pnl.period === "month" ? (
        <Alert status="accent">
          <Alert.Content>
            <Alert.Title>{`เดือนนี้ยังไม่สิ้นสุด — ข้อมูลถึง ${formatShortDate(today)}`}</Alert.Title>
            <Alert.Description>ค่าใช้จ่ายประจำนับเต็มเดือนตั้งแต่วันที่ 1 · ค่าแรงขึ้นเมื่อทำเครื่องหมายรอบจ่ายว่าจ่ายแล้ว</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      {missing > 0 ? (
        <Alert status="warning">
          <Alert.Content>
            <Alert.Title>{`${missing.toLocaleString("en-US")} รายการไม่มีต้นทุน — ต้นทุนขายอาจต่ำกว่าจริง`}</Alert.Title>
            <Link href={`/pos/reports/pnl/items?${periodQuery(choice)}` as Route} className="text-small text-text-accent">
              ดูกำไรต่อเมนู ›
            </Link>
          </Alert.Content>
        </Alert>
      ) : null}
    </>
  );
}
