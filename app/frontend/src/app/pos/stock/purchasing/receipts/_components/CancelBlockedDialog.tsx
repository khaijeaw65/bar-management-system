"use client";

import { AlertDialog, Button } from "@heroui/react";
import { useRouter } from "next/navigation";

// receipts·6 (Screen.dc.html:361-371): the API's reason, and the way out — a stock adjustment.
export function CancelBlockedDialog({ label, message, onClose }: Readonly<{ label: string; message: string; onClose: () => void }>) {
  const router = useRouter();
  return (
    <AlertDialog.Root isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <AlertDialog.Backdrop>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>ยกเลิกใบรับ {label} ไม่ได้</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="flex flex-col gap-2">
              <p className="text-text-danger">{message}</p>
              <p className="text-small text-text-muted">แก้ด้วย ปรับยอดสต็อก พร้อมเหตุผล (สต็อก › ของหาย › ปรับยอด)</p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button variant="secondary" onPress={onClose}>ปิด</Button>
              <Button onPress={() => router.push("/pos/stock/loss")}>ไปที่ปรับยอดสต็อก</Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog.Root>
  );
}
