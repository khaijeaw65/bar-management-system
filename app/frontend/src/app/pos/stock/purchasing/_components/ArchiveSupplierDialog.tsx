"use client";

import { AlertDialog, Button } from "@heroui/react";

// P-3: ปิดใช้งาน asks first; the supplier's history stays.
export function ArchiveSupplierDialog({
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
              <p className="text-text-muted">ซ่อนจากรายการผู้ขายและตัวเลือกร้าน · ใบสั่งซื้อและใบรับของเดิมยังอยู่</p>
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
