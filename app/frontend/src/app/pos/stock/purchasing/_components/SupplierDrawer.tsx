"use client";

import type { Supplier } from "@bar/contracts";
import { Button, FieldError, Label, TextArea, TextField } from "@heroui/react";
import { Archive, Check } from "lucide-react";
import { useSupplierForm } from "../_hooks/useSupplierForm";
import { ArchiveSupplierDialog } from "./ArchiveSupplierDialog";
import { FormField } from "./FormField";
import { SideDrawer } from "./SideDrawer";

interface SupplierDrawerProps {
  /** null = เพิ่มผู้ขาย */
  supplier: Supplier | null;
  /** Credit days a new supplier starts with: 30 from ผู้ขาย, 0 from cash buy's "+ เพิ่มร้านใหม่" (P-3). */
  creditDays: number;
  onSaved?: (saved: Supplier) => void;
  onClose: () => void;
}

// suppliers·2 (Screen.dc.html:372-395) without the "ส่งรายการ" list (P-12).
export function SupplierDrawer({ supplier, creditDays, onSaved, onClose }: Readonly<SupplierDrawerProps>) {
  const form = useSupplierForm(supplier, creditDays, (saved) => onSaved?.(saved), onClose);

  const footer = (
    <>
      {supplier ? (
        <Button variant="ghost" size="sm" isDisabled={form.pending} onPress={form.askArchive}>
          <Archive aria-hidden size={16} />
          ปิดใช้งาน
        </Button>
      ) : null}
      <div className="flex-1" />
      <Button variant="secondary" isDisabled={form.pending} onPress={onClose}>
        ยกเลิก
      </Button>
      <Button isDisabled={form.pending} onPress={form.save}>
        <Check aria-hidden size={16} />
        {form.pending ? "กำลังบันทึก…" : "บันทึก"}
      </Button>
    </>
  );

  return (
    <SideDrawer title={supplier ? "แก้ไขผู้ขาย" : "เพิ่มผู้ขาย"} pending={form.pending} onClose={onClose} footer={footer}>
      {form.formError ? <p role="alert" className="text-small text-text-danger">{form.formError}</p> : null}
      <FormField label="ชื่อผู้ขาย" value={form.draft.name} error={form.errors.name} onChange={(name) => form.set({ name })} />
      <div className="grid grid-cols-2 gap-2.5">
        <FormField label="ผู้ติดต่อ" value={form.draft.contactName} error={form.errors.contactName} onChange={(contactName) => form.set({ contactName })} />
        <FormField label="LINE ID" value={form.draft.lineId} error={form.errors.lineId} onChange={(lineId) => form.set({ lineId })} />
      </div>
      <FormField label="โทร (ไม่บังคับ)" placeholder="0X-XXX-XXXX" value={form.draft.phone} error={form.errors.phone} onChange={(phone) => form.set({ phone })} />
      <div className="flex max-w-55 flex-col gap-1">
        <FormField label="เครดิต (วัน)" suffix="วัน" numeric value={form.draft.creditDays} error={form.errors.creditDays} onChange={(days) => form.set({ creditDays: days })} />
      </div>
      <p className="text-small text-text-muted">0 = จ่ายตอนส่ง · ครบกำหนด = วันรับของ + จำนวนวัน · ใบรับของผู้ขายนี้เริ่มที่ ยังไม่จ่าย ถ้ามีเครดิต</p>
      <TextField value={form.draft.note} onChange={(note) => form.set({ note })} isInvalid={Boolean(form.errors.note)}>
        <Label>หมายเหตุ (ไม่บังคับ)</Label>
        <TextArea rows={2} />
        {form.errors.note ? <FieldError>{form.errors.note}</FieldError> : null}
      </TextField>
      {form.confirming && supplier ? (
        <ArchiveSupplierDialog name={supplier.name} pending={form.pending} onConfirm={form.archive} onCancel={form.cancelArchive} />
      ) : null}
    </SideDrawer>
  );
}
