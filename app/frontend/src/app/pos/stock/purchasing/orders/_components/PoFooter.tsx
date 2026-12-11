"use client";

import type { PurchaseOrder } from "@bar/contracts";
import { Button } from "@heroui/react";
import { PackageCheck, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import type { PoEditorState } from "../_hooks/usePoEditor";
import { SendAction } from "./SendAction";

interface PoFooterProps {
  po: PurchaseOrder | null;
  editor: PoEditorState;
  onCancel: () => void;
}

// Board footer (Screen.dc.html:188-195): ลบร่าง / ยกเลิกใบสั่งซื้อ, the hint, บันทึก(ร่าง), ส่งใบสั่งซื้อ, รับของ (P-5, P-6).
export function PoFooter({ po, editor, onCancel }: Readonly<PoFooterProps>) {
  const draft = po === null || po.status === "draft";
  return (
    <div className="sticky bottom-0 flex flex-wrap items-center gap-2.5 border-t border-line bg-surface-bar py-3">
      {po ? (
        <Button variant="ghost" size="sm" isDisabled={editor.pending} onPress={onCancel}>
          <Trash2 aria-hidden size={16} />
          {draft ? "ลบร่าง" : "ยกเลิกใบสั่งซื้อ"}
        </Button>
      ) : null}
      <div className="flex-1" />
      <Button variant="secondary" isDisabled={editor.pending} onPress={editor.save}>
        {draft ? "บันทึกร่าง" : "บันทึก"}
      </Button>
      {po ? <SendAction po={po} blocked={editor.dirty} /> : <BlockedSend />}
      {po ? (
        <Link href={`/pos/stock/purchasing/orders/${po.id}/receive`} className="inline-flex h-10 items-center gap-2 rounded-full bg-surface-raised px-4 text-body-strong hover:bg-surface-press">
          <PackageCheck aria-hidden size={16} />
          รับของ
        </Link>
      ) : null}
    </div>
  );
}

/** A new, unsaved PO cannot be sent yet (P-6). */
function BlockedSend() {
  return (
    <div className="flex items-center gap-2">
      <span className="text-small text-text-muted">บันทึกก่อนส่ง</span>
      <Button isDisabled>
        <Send aria-hidden size={16} />
        ส่งใบสั่งซื้อ
      </Button>
    </div>
  );
}
