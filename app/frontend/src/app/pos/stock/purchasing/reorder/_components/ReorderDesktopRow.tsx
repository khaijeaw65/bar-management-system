"use client";

import type { ReorderItem } from "@bar/contracts";
import { Checkbox, Label } from "@heroui/react";
import { formatStock } from "@/lib/stock/quantity";
import { cn } from "@/lib/utils/cn";
import { formatTHB } from "@/lib/utils/format";
import { FormField } from "../../_components/FormField";
import { Picker } from "../../_components/Picker";
import { ToneBadge } from "../../_components/ToneBadge";
import { unitLabel } from "../../_lib/labels";
import { reorderMeta, reorderRowPrice, reorderStatusBadge } from "../../_lib/reorder";
import type { ReorderState } from "../_hooks/useReorder";
import { ReorderSourceCell } from "./ReorderSourceCell";

interface ReorderDesktopRowProps {
  item: ReorderItem;
  isUnassigned: boolean;
  state: ReorderState;
}

const cell = "border-b border-line-hairline px-2.5 py-2.5 align-top";

// Board Screen.dc.html:116-123 + PG5 default-supplier picker on unassigned rows (P-8, P-10).
export function ReorderDesktopRow({ item, isUnassigned, state }: Readonly<ReorderDesktopRowProps>) {
  const locked = state.submitting || state.assigning;
  const qty = state.qtyOf(item);
  const price = reorderRowPrice(item, qty);
  const meta = reorderMeta(item);
  const badge = reorderStatusBadge(item);

  return (
    <tr>
      <td className={cn(cell, "pt-3")}>
        <Checkbox aria-label={`สั่ง ${item.name}`} isDisabled={isUnassigned || locked} isSelected={state.isChecked(item)} onChange={(on) => state.toggle(item.inventoryItemId, on)}>
          <Checkbox.Content aria-label={`สั่ง ${item.name}`}>
            <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
            <Label className="sr-only">{`สั่ง ${item.name}`}</Label>
          </Checkbox.Content>
        </Checkbox>
      </td>
      <th scope="row" className={cn(cell, "text-left font-normal")}>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="block truncate text-body-strong">{item.name}</span>
          {meta ? <span className="block truncate text-small text-text-muted">{meta}</span> : null}
          {isUnassigned ? (
            <Picker label={`ผู้ขายประจำ ${item.name}`} value={null} placeholder="ตั้งผู้ขายประจำ" options={state.supplierOptions} hideLabel isDisabled={locked} onPick={(supplierId) => state.assignSupplier(item.inventoryItemId, supplierId)} />
          ) : null}
        </div>
      </th>
      <td className={cell}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="tabular-nums">{formatStock(item)}</span>
          {badge ? <ToneBadge tone={badge.tone} label={badge.label} /> : null}
        </div>
      </td>
      <td className={cell}><ReorderSourceCell item={item} /></td>
      <td className={cell}>
        <FormField label={`จำนวนสั่ง ${item.name}`} hideLabel numeric suffix={unitLabel(item)} value={qty} error={state.errorOf(item.inventoryItemId)} isDisabled={locked} onChange={(val) => state.setQty(item.inventoryItemId, val)} />
      </td>
      <td className={cn(cell, "pt-3.5 text-right tabular-nums")}>{price === null ? "—" : formatTHB(price)}</td>
    </tr>
  );
}
