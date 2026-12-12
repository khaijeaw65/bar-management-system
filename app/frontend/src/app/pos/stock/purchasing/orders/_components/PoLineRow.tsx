"use client";

import { Button } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { formatTHB } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { FormField } from "../../_components/FormField";
import { baseWord, unitLabel } from "../../_lib/labels";
import { lineTotal, multiplyQty } from "../../_lib/money";
import type { PoLineDraft } from "../../_lib/po-form";
import { containersPerPurchase } from "../../_lib/units";
import type { PoEditorState } from "../_hooks/usePoEditor";

const cell = "border-b border-line-hairline px-3 py-2.5 align-top";

// One PO line: name + purchase-unit meta, qty in purchase units, "= n ขวด", price per purchase unit, total, remove (P-5).
export function PoLineRow({ line, editor, readOnly }: Readonly<{ line: PoLineDraft; editor: PoEditorState; readOnly: boolean }>) {
  const show = editor.tried ? editor.check : null;
  const total = lineTotal(line.qty, line.price);
  const per = line.purchaseUnit ? containersPerPurchase(line) : null;
  const stock = per ? multiplyQty(line.qty, per) : null;

  return (
    <tr>
      <th scope="row" className={cn(cell, "text-left font-normal")}>
        <span className="block truncate text-body-strong">{line.name}</span>
        {per ? <span className="block truncate text-small text-text-muted">{`${line.purchaseUnit} = ${per} ${baseWord(line)}`}</span> : null}
      </th>
      <td className={cell}>
        <FormField label={`จำนวน ${line.name}`} hideLabel numeric suffix={unitLabel(line)} value={line.qty} isDisabled={readOnly} error={show?.qty[line.inventoryItemId]} onChange={(qty) => editor.setLine(line.inventoryItemId, { qty })} />
      </td>
      <td className={cn(cell, "pt-4 text-small tabular-nums text-text-muted")}>{stock ? `= ${stock} ${baseWord(line)}` : "—"}</td>
      <td className={cell}>
        <FormField label={`ราคา ${line.name}`} hideLabel numeric prefix="฿" value={line.price} isDisabled={readOnly} error={show?.price[line.inventoryItemId]} onChange={(price) => editor.setLine(line.inventoryItemId, { price })} />
      </td>
      <td className={cn(cell, "pt-4 text-right tabular-nums")}>{total === null ? "—" : formatTHB(total)}</td>
      <td className={cell}>
        {readOnly ? null : (
          <Button isIconOnly size="sm" variant="ghost" aria-label={`ลบ ${line.name}`} onPress={() => editor.removeLine(line.inventoryItemId)}>
            <Trash2 aria-hidden size={16} />
          </Button>
        )}
      </td>
    </tr>
  );
}
