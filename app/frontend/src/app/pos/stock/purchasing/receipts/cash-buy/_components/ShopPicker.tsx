"use client";

import type { Supplier } from "@bar/contracts";
import { useState } from "react";
import { Picker } from "../../../_components/Picker";
import { SupplierDrawer } from "../../../_components/SupplierDrawer";

const NEW_SHOP = "new";

interface ShopPickerProps {
  suppliers: Supplier[];
  value: string | null;
  disabled: boolean;
  onChange: (supplierId: string) => void;
}

// PS1: ร้าน = the supplier list + "+ เพิ่มร้านใหม่" (the supplier drawer, เครดิต 0; the new shop is then chosen).
export function ShopPicker({ suppliers, value, disabled, onChange }: Readonly<ShopPickerProps>) {
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<Supplier | null>(null);
  const known = added && !suppliers.some((entry) => entry.id === added.id) ? [...suppliers, added] : suppliers;
  const chosen = known.find((entry) => entry.id === value);
  const options = [...known.map((entry) => ({ id: entry.id, label: entry.name })), { id: NEW_SHOP, label: "+ เพิ่มร้านใหม่" }];

  return (
    <div className="flex max-w-110 flex-col gap-1">
      <Picker label="ร้าน (ผู้ขาย)" value={chosen?.name ?? null} options={options} isDisabled={disabled} placeholder="ไม่ระบุร้าน"
        onPick={(id) => (id === NEW_SHOP ? setAdding(true) : onChange(id))} />
      <span className="text-small text-text-muted">เลือกจากผู้ขายที่มีอยู่ หรือ + เพิ่มร้านใหม่ (เครดิต 0 วัน) · ไม่เลือกก็ได้</span>
      {adding ? (
        <SupplierDrawer supplier={null} creditDays={0} onClose={() => setAdding(false)} onSaved={(saved) => { setAdded(saved); onChange(saved.id); }} />
      ) : null}
    </div>
  );
}
