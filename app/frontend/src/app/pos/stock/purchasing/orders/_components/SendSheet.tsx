"use client";

import type { PurchaseOrder } from "@bar/contracts";
import { Button, TextArea } from "@heroui/react";
import { Copy, Share2, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { useSuppliers } from "../../_hooks/useSuppliers";
import type { SendState } from "../_hooks/useSendPo";

// journey-1·3 / phone·390 (Screen.dc.html:321-334): a centred 560 px dialog ≥ md, a full-width bottom sheet below (P-13).
export function SendSheet({ title, message, po, send }: Readonly<{ title: string; message: string; po: PurchaseOrder; send: SendState }>) {
  const titleId = useId();
  const text = useRef<HTMLTextAreaElement>(null);
  const supplier = useSuppliers().data?.find((entry) => entry.id === po.supplierId);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const contact = `${supplier?.contactName ?? "ผู้ขาย"}${supplier?.lineId ? ` (${supplier.lineId})` : ""}`;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") send.dismiss();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [send]);

  const select = () => {
    text.current?.focus();
    text.current?.select();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-(--scrim) md:items-center md:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex w-full flex-col gap-3 rounded-t-card bg-surface-overlay p-5.5 shadow-(--shadow-dialog) md:w-140 md:rounded-card">
        <div className="flex items-center gap-2">
          <h2 id={titleId} className="flex-1 text-title">{title}</h2>
          <Button isIconOnly variant="ghost" aria-label="ปิด" onPress={send.dismiss}>
            <X aria-hidden size={20} />
          </Button>
        </div>
        <TextArea ref={text} readOnly aria-label="ข้อความใบสั่งซื้อ" rows={8} value={message} className="font-mono text-small" />
        {send.copyFailed ? <p role="alert" className="text-small text-text-danger">คัดลอกไม่ได้ — เลือกข้อความแล้วคัดลอกเอง</p> : null}
        <p className="text-small text-text-muted">คัดลอกแล้ววางในแชท LINE ของ{contact} · ส่งแล้ว เลิกทำได้</p>
        <div className={canShare ? "grid grid-cols-2 gap-2.5" : "grid gap-2.5"}>
          {canShare ? (
            <Button variant="secondary" fullWidth onPress={() => void send.share()}>
              <Share2 aria-hidden size={16} />
              แชร์…
            </Button>
          ) : null}
          <Button fullWidth onPress={() => void send.copy(select)}>
            <Copy aria-hidden size={16} />
            คัดลอกข้อความ
          </Button>
        </div>
      </div>
    </div>
  );
}
