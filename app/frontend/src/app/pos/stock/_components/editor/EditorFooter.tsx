"use client";

import { Button } from "@heroui/react";
import { Archive, Check, Info } from "lucide-react";

export function EditorFooter({
  isNew,
  pending,
  onArchive,
  onCancel,
}: Readonly<{ isNew: boolean; pending: boolean; onArchive: () => void; onCancel: () => void }>) {
  return (
    <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-line-hairline bg-surface-overlay py-3">
      {isNew ? null : (
        <Button variant="ghost" size="sm" onPress={onArchive}>
          <Archive size={16} aria-hidden />
          ปิดใช้งาน
        </Button>
      )}
      <span className="flex flex-1 items-center gap-1.5 text-small text-text-muted">
        <Info size={14} aria-hidden />
        {isNew ? "ยอดยกมาแก้ได้ครั้งเดียว — หลังบันทึกใช้ รับของ / นับสต็อก" : "คงเหลือไม่แก้ในหน้านี้ — ใช้ รับของ / นับสต็อก"}
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" isDisabled={pending} onPress={onCancel}>
          ยกเลิก
        </Button>
        <Button type="submit" isPending={pending} isDisabled={pending}>
          <Check size={16} aria-hidden />
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </Button>
      </div>
    </div>
  );
}
