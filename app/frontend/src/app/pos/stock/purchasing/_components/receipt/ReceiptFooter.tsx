"use client";

import { Button } from "@heroui/react";
import { Check, Info } from "lucide-react";

interface ReceiptFooterProps {
  cash: boolean;
  pending: boolean;
  uploading: boolean;
  onSave: () => void;
  onCancel: () => void;
}

// Board footer (Screen.dc.html:247-253): the mode's note, ยกเลิก, save — locked while saving or a photo uploads.
export function ReceiptFooter({ cash, pending, uploading, onSave, onCancel }: Readonly<ReceiptFooterProps>) {
  return (
    <div className="sticky bottom-0 flex flex-wrap items-center gap-2.5 border-t border-line bg-surface-bar py-3">
      <span className="flex min-w-60 flex-1 items-center gap-1.5 text-small text-text-faint">
        <Info aria-hidden size={14} className="shrink-0" />
        {cash
          ? "ซื้อหน้าร้านไม่ต้องมีใบสั่งซื้อ · ใบเสร็จนี้ลงต้นทุนและ P&L ทันที"
          : "บันทึกแล้วแก้ไม่ได้ — ผิดให้ ยกเลิกใบรับ แล้วบันทึกใหม่ — ยกเลิกได้ถ้าไม่มีใบรับที่ใหม่กว่ารับของรายการเดียวกัน"}
      </span>
      <div className="grid w-full grid-cols-2 gap-2.5 md:w-96">
        <Button variant="secondary" fullWidth isDisabled={pending} onPress={onCancel}>ยกเลิก</Button>
        <Button fullWidth isDisabled={pending || uploading} onPress={onSave}>
          {pending ? null : <Check aria-hidden size={16} />}
          {pending ? "กำลังบันทึก…" : cash ? "บันทึกซื้อหน้าร้าน" : "บันทึกรับของ"}
        </Button>
      </div>
    </div>
  );
}
