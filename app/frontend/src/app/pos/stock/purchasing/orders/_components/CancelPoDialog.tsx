"use client";

import { AlertDialog, Button } from "@heroui/react";

// P-5: ลบร่าง (draft) and ยกเลิกใบสั่งซื้อ (sent) both cancel the PO after this confirm.
export function CancelPoDialog({ poNo, pending, onConfirm, onClose }: Readonly<{ poNo: string; pending: boolean; onConfirm: () => void; onClose: () => void }>) {
  return (
    <AlertDialog.Root isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <AlertDialog.Backdrop isDismissable={false}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>ยกเลิก {poNo}?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p className="text-text-muted">ใบสั่งซื้อนี้จะเป็น ยกเลิก และรับของไม่ได้อีก · ประวัติยังอยู่ในรายการใบสั่งซื้อ</p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button variant="secondary" isDisabled={pending} onPress={onClose}>ไม่ยกเลิก</Button>
              <Button variant="danger" isPending={pending} onPress={onConfirm}>ยกเลิกใบสั่งซื้อ</Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog.Root>
  );
}
