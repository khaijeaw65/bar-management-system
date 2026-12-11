"use client";

import type { PurchaseOrder } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Send } from "lucide-react";
import { useSendPo } from "../_hooks/useSendPo";
import { SendSheet } from "./SendSheet";

// P-6: ส่งใบสั่งซื้อ is disabled while the form has unsaved changes; a tap sends, then opens the sheet.
export function SendAction({ po, blocked }: Readonly<{ po: PurchaseOrder; blocked: boolean }>) {
  const send = useSendPo(po);
  return (
    <div className="flex items-center gap-2">
      {blocked ? <span className="text-small text-text-muted">บันทึกก่อนส่ง</span> : null}
      <Button isDisabled={blocked || send.pending} onPress={send.send}>
        <Send aria-hidden size={16} />
        ส่งใบสั่งซื้อ
      </Button>
      {send.sheet ? <SendSheet title={`ส่ง ${po.poNo} ถึง ${po.supplierName}`} message={send.sheet.message} po={po} send={send} /> : null}
    </div>
  );
}
