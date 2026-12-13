"use client";

import type { ReorderItem } from "@bar/contracts";
import { Checkbox, Label } from "@heroui/react";
import { formatStock } from "@/lib/stock/quantity";
import { FormField } from "../../_components/FormField";
import { Picker } from "../../_components/Picker";
import { unitLabel } from "../../_lib/labels";
import type { ReorderState } from "../_hooks/useReorder";

interface ReorderPhoneRowProps {
  item: ReorderItem;
  isUnassigned: boolean;
  state: ReorderState;
}

// Board phone · 390 reorder (Screen.dc.html:126-134) + PG5 default-supplier picker on unassigned cards.
export function ReorderPhoneRow({ item, isUnassigned, state }: Readonly<ReorderPhoneRowProps>) {
  const locked = state.submitting || state.assigning;
  const qty = state.qtyOf(item);
  const src = item.reason === "request" ? "พนักงานแจ้ง" : "ระบบ";

  return (
    <div className="flex flex-col gap-2 py-2.5">
      <div className="flex items-center gap-2.5">
        <Checkbox aria-label={`สั่ง ${item.name}`} isDisabled={isUnassigned || locked} isSelected={state.isChecked(item)} onChange={(on) => state.toggle(item.inventoryItemId, on)}>
          <Checkbox.Content aria-label={`สั่ง ${item.name}`}>
            <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
            <Label className="sr-only">{`สั่ง ${item.name}`}</Label>
          </Checkbox.Content>
        </Checkbox>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-body-strong">{item.name}</span>
          <span className="truncate text-small tabular-nums text-text-muted">{`${formatStock(item)} · ${src}`}</span>
        </div>
        <div className="w-28 shrink-0">
          <FormField label={`จำนวนสั่ง ${item.name}`} hideLabel numeric suffix={unitLabel(item)} value={qty} error={state.errorOf(item.inventoryItemId)} isDisabled={locked} onChange={(val) => state.setQty(item.inventoryItemId, val)} />
        </div>
      </div>
      {isUnassigned ? (
        <Picker label={`ผู้ขายประจำ ${item.name}`} value={null} placeholder="ตั้งผู้ขายประจำ" options={state.supplierOptions} hideLabel isDisabled={locked} onPick={(supplierId) => state.assignSupplier(item.inventoryItemId, supplierId)} />
      ) : null}
    </div>
  );
}
