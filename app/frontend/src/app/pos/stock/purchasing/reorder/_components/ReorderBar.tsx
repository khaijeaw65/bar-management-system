"use client";

import { Button } from "@heroui/react";
import { FilePlus } from "lucide-react";

interface ReorderBarProps {
  count: number;
  submitting: boolean;
  onSubmit: () => void;
}

const HINT =
  "รวมจาก ของที่ถึงเกณฑ์เตือน (ใกล้หมด / หมด) + ที่พนักงานแจ้งขอสั่ง (แอป / เช็กลิสต์ปิดกะ) — จำนวนแนะนำแก้ได้ (R2)";

// Board Screen.dc.html:96-100: hint + primary button "สร้างใบสั่งซื้อ n ใบ" (full width on phone · 390).
export function ReorderBar({ count, submitting, onSubmit }: Readonly<ReorderBarProps>) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <p className="min-w-0 flex-1 text-small text-text-muted">{HINT}</p>
      <Button
        variant="primary"
        size="md"
        isPending={submitting}
        isDisabled={submitting || count === 0}
        className="w-full md:w-auto"
        onPress={onSubmit}
      >
        <FilePlus aria-hidden size={16} />
        {submitting ? "กำลังสร้าง…" : `สร้างใบสั่งซื้อ ${count} ใบ`}
      </Button>
    </div>
  );
}
