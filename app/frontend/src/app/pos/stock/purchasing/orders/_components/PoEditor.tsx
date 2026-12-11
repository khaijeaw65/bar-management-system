"use client";

import type { StockListItem, PurchaseOrder, Supplier } from "@bar/contracts";
import { Alert } from "@heroui/react";
import { useState } from "react";
import { usePoEditor } from "../_hooks/usePoEditor";
import { CancelPoDialog } from "./CancelPoDialog";
import { PoFooter } from "./PoFooter";
import { PoHeader } from "./PoHeader";
import { PoLines } from "./PoLines";
import { PoNote } from "./PoNote";
import { PoSupplier } from "./PoSupplier";

interface PoEditorProps {
  po: PurchaseOrder | null;
  suppliers: Supplier[];
  items: StockListItem[];
}

// po·3 / po·4 (Screen.dc.html:164-198). received / closed_short / cancelled open read-only (P-5).
export function PoEditor({ po, suppliers, items }: Readonly<PoEditorProps>) {
  const editor = usePoEditor(po);
  const [confirming, setConfirming] = useState(false);
  const readOnly = po !== null && po.status !== "draft" && po.status !== "sent";
  const show = editor.tried ? editor.check : null;

  return (
    <div className="flex flex-col gap-4">
      <PoHeader po={po} />
      {show && show.alert.length > 0 ? (
        <Alert status="danger" role="alert">
          <Alert.Content>
            <Alert.Title>ยังบันทึกไม่ได้ — แก้ {show.alert.length} จุด</Alert.Title>
            <Alert.Description>{show.alert.join(" · ")}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      {editor.formError ? <p role="alert" className="text-small text-text-danger">{editor.formError}</p> : null}
      <PoSupplier po={po} suppliers={suppliers} value={editor.draft.supplierId} error={show?.supplier ?? null} onPick={editor.setSupplier} />
      <PoLines editor={editor} items={items} readOnly={readOnly} />
      <PoNote value={editor.draft.note} readOnly={readOnly} onChange={editor.setNote} />
      {readOnly ? null : <PoFooter po={po} editor={editor} onCancel={() => setConfirming(true)} />}
      {confirming && po ? (
        <CancelPoDialog poNo={po.poNo} pending={editor.pending} onConfirm={editor.cancel} onClose={() => setConfirming(false)} />
      ) : null}
    </div>
  );
}
