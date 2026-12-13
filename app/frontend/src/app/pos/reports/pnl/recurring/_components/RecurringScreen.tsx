"use client";

import { Button, Skeleton } from "@heroui/react";
import { History, Plus } from "lucide-react";
import { LoadError } from "@/components/ui/LoadError";
import { InfoLine } from "../../_components/InfoLine";
import { PnlHead } from "../../_components/PnlHead";
import { useFinanceMonth } from "../../_hooks/useFinanceMonth";
import { useRecurringScreen } from "../_hooks/useRecurringScreen";
import { RecurringChips } from "./RecurringChips";
import { RecurringDialogs } from "./RecurringDialogs";
import { RecurringTable } from "./RecurringTable";

// AC 7 — ค่าใช้จ่ายประจำ (CD-22 recurring·1–3, J2).
export function RecurringScreen() {
  const { current } = useFinanceMonth();
  const screen = useRecurringScreen(current);
  const { list } = screen.data;
  const action = (
    <Button isDisabled={current === null} onPress={() => screen.setDialog({ kind: "add" })}>
      <Plus aria-hidden size={16} />
      เพิ่มค่าใช้จ่ายประจำ
    </Button>
  );

  return (
    <>
      <PnlHead title="ค่าใช้จ่ายประจำ" action={action} />
      <RecurringChips rows={list.data ?? []} filter={screen.filter} onChoose={screen.setFilter} />
      <InfoLine icon={History}>นับเดือนละครั้งทุกเดือนที่ใช้อยู่ (ตั้งแต่เดือนเริ่ม ถึงเดือนสิ้นสุด) · เปลี่ยนจำนวน = สิ้นสุดอันเดิม + เริ่มอันใหม่ เดือนที่ผ่านมาไม่เปลี่ยน</InfoLine>
      {list.isError ? <LoadError title="โหลดค่าใช้จ่ายประจำไม่สำเร็จ" onRetry={() => void list.refetch()} /> : null}
      {screen.shown === undefined && !list.isError ? <Skeleton className="h-40 rounded-lg" /> : null}
      {screen.shown ? (
        <RecurringTable rows={screen.shown} onChange={(row) => screen.setDialog({ kind: "change", row })} onEnd={(row) => screen.setDialog({ kind: "end", row })} />
      ) : null}
      {current ? <RecurringDialogs screen={screen} current={current} /> : null}
    </>
  );
}
