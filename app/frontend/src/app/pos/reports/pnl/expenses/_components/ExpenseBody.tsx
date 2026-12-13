"use client";

import type { ExpenseRow } from "@bar/contracts";
import { Button, Skeleton } from "@heroui/react";
import { Plus, Wallet } from "lucide-react";
import { LoadError } from "@/components/ui/LoadError";
import { ExpenseTable } from "./ExpenseTable";

const SKELETON_ROWS = 4;

interface ExpenseBodyProps {
  month: string;
  /** The rows the chip shows; undefined while loading. */
  rows: readonly ExpenseRow[] | undefined;
  /** The month has no rows at all (not just none for the chip). */
  monthEmpty: boolean;
  filterLabel: string | null;
  failed: boolean;
  onRetry: () => void;
  onAdd: () => void;
  onEdit: (row: ExpenseRow) => void;
  onDelete: (row: ExpenseRow) => void;
}

// AC 6: loading · error (expenses·10) · empty (expenses·9) · the table.
export function ExpenseBody({ month, rows, monthEmpty, filterLabel, failed, onRetry, onAdd, onEdit, onDelete }: Readonly<ExpenseBodyProps>) {
  if (failed) return <LoadError title="โหลดค่าใช้จ่ายไม่สำเร็จ" description="ตรวจการเชื่อมต่อแล้วลองอีกครั้ง" onRetry={onRetry} />;
  if (rows === undefined) {
    return <div className="flex flex-col gap-2">{Array.from({ length: SKELETON_ROWS }, (_, index) => <Skeleton key={index} className="h-10 rounded-lg" />)}</div>;
  }
  if (monthEmpty) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
        <span className="flex size-18 items-center justify-center rounded-full border border-line bg-surface-raised text-text-muted"><Wallet aria-hidden size={28} /></span>
        <h2 className="text-title">ยังไม่มีค่าใช้จ่ายเดือนนี้</h2>
        <p className="max-w-115 text-body-md text-text-muted">ค่าใช้จ่ายประจำนับให้เองทุกเดือนที่ใช้อยู่ · ค่าแรง อีเวนต์ และของไม่นับสต็อกจากใบรับของเข้ามาเอง · ที่เหลือกด บันทึกค่าใช้จ่าย</p>
        <Button onPress={onAdd}><Plus aria-hidden size={16} />บันทึกค่าใช้จ่าย</Button>
      </div>
    );
  }
  return (
    <>
      <ExpenseTable month={month} rows={rows} filterLabel={filterLabel} onEdit={onEdit} onDelete={onDelete} />
      <p className="text-small text-text-faint">ค่าแรงมาจากรอบจ่ายที่ทำเครื่องหมายจ่ายแล้ว · อีเวนต์มาจากค่าศิลปิน · ใบรับของมาเฉพาะบรรทัด ไม่นับสต็อก (ของเข้าสต็อกเป็นต้นทุนตอนขาย)</p>
    </>
  );
}
