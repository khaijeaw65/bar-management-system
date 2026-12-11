"use client";

import { AlertDialog, Button } from "@heroui/react";

// G1: the archive confirm reuses the editor·9 board; leaving the dialog keeps the form.
export function ArchiveDialog({
  name,
  pending,
  onConfirm,
  onCancel,
}: Readonly<{ name: string; pending: boolean; onConfirm: () => void; onCancel: () => void }>) {
  return (
    <AlertDialog.Root isOpen onOpenChange={(open) => { if (!open) onCancel(); }}>
      <AlertDialog.Backdrop isDismissable={false}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>ปิดใช้งาน {name}?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p className="text-text-muted">
                ซ่อนจากรายการและหยุดตัดสต็อก · ประวัติขาย รับของ และนับ ยังเก็บไว้ในรายงาน · สูตรเมนูที่ใช้อยู่จะมีเตือนในหน้าแก้ไขเมนู
              </p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button variant="secondary" isDisabled={pending} onPress={onCancel}>ยกเลิก</Button>
              <Button variant="danger" isPending={pending} onPress={onConfirm}>ปิดใช้งาน</Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog.Root>
  );
}
