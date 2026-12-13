"use client";

import { Button, Skeleton } from "@heroui/react";
import { Info, Plus } from "lucide-react";
import { LoadError } from "@/components/ui/LoadError";
import { InfoLine } from "../../_components/InfoLine";
import { PnlHead } from "../../_components/PnlHead";
import { useFinanceMonth } from "../../_hooks/useFinanceMonth";
import { formatMonthName } from "../../_lib/months";
import { useCategoriesScreen } from "../_hooks/useCategoriesScreen";
import { countCategories, listedTotal } from "../_lib/counts";
import { CategoryDialogs } from "./CategoryDialogs";
import { CategoryTable } from "./CategoryTable";

// AC 8–9 — หมวด (CD-22 recurring·4–11, J3). Counts are the shared month's expense list (P-2).
export function CategoriesScreen() {
  const { month } = useFinanceMonth();
  const screen = useCategoriesScreen(month);
  const { categories, rows, templates } = screen.data;
  const failed = categories.isError || rows.isError || templates.isError;
  const counted = categories.data && rows.data && templates.data ? countCategories(categories.data, rows.data, templates.data) : null;
  const retry = () => void Promise.all([categories.refetch(), rows.refetch(), templates.refetch()]);
  const action = <Button onPress={() => screen.setDialog({ kind: "add" })}><Plus aria-hidden size={16} />เพิ่มหมวด</Button>;

  return (
    <>
      <PnlHead title="หมวดค่าใช้จ่าย" action={action} />
      <InfoLine icon={Info}>ลบหมวด = ซ่อนจากตัวเลือกทุกที่ · รายการเดิมยังนับใน P&L และแสดงเป็น &quot;ชื่อหมวด (ลบแล้ว)&quot; · ต้องใส่ PIN เจ้าของ · หมวดระบบลบไม่ได้</InfoLine>
      {failed ? <LoadError title="โหลดหมวดไม่สำเร็จ" onRetry={retry} /> : null}
      {!failed && (counted === null || month === null) ? <Skeleton className="h-60 rounded-lg" /> : null}
      {counted && month ? (
        <CategoryTable rows={counted} countHeader={`${formatMonthName(month)} (${listedTotal(counted)})`} onAction={screen.onAction} />
      ) : null}
      <CategoryDialogs screen={screen} />
    </>
  );
}
