"use client";

import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { formatTHB } from "@/lib/utils/format";
import { unitLabel } from "../../_lib/labels";
import { draftTotal, type ItemInfo } from "../../_lib/receipt-form";
import type { ReceiptFormState } from "../../_hooks/useReceiptForm";
import { CashLineCard, EXPENSE } from "./CashLineCard";
import { ReceiveLineCard } from "./ReceiveLineCard";

// Board RC table (Screen.dc.html:209-229): the lines as one list (rows ≥ md, cards at 390), เพิ่มบรรทัด (cash), รวม.
export function ReceiptLines({ form, items }: Readonly<{ form: ReceiptFormState; items: ItemInfo[] }>) {
  const { lines } = form.draft;
  const errorsOf = (key: string) => (form.tried ? (form.check.lines[key] ?? {}) : {});
  const cash = lines.some((line) => line.kind === "cash");
  const optionsFor = (own: string | null) => {
    const used = new Set(lines.flatMap((line) => (line.kind === "cash" && line.pick && line.pick !== EXPENSE ? [line.pick.inventoryItemId] : [])));
    const stock = items.filter((item) => item.inventoryItemId === own || !used.has(item.inventoryItemId));
    return [...stock.map((item) => ({ id: item.inventoryItemId, label: `${item.name} · ${unitLabel(item)}` })), { id: EXPENSE, label: "ค่าใช้จ่าย (ไม่นับสต็อก)" }];
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-card bg-surface-card">
      <ul aria-label="รายการรับของ" className="flex flex-col">
        {lines.map((line, index) =>
          line.kind === "po" ? (
            <ReceiveLineCard key={line.key} line={line} errors={errorsOf(line.key)} disabled={form.pending} onChange={(patch) => form.setReceiveLine(line.key, patch)} />
          ) : (
            <CashLineCard key={line.key} line={line} index={index} errors={errorsOf(line.key)} items={items} disabled={form.pending} removable={lines.length > 1}
              options={optionsFor(line.pick && line.pick !== EXPENSE ? line.pick.inventoryItemId : null)}
              onChange={(patch) => form.setCashLine(line.key, patch)} onRemove={() => form.removeLine(line.key)} />
          ),
        )}
      </ul>
      {cash ? (
        <div className="border-b border-line-hairline px-2 py-1.5">
          <Button variant="ghost" size="sm" isDisabled={form.pending} onPress={form.addLine}>
            <Plus aria-hidden size={16} />
            เพิ่มบรรทัด
          </Button>
        </div>
      ) : null}
      <div className="flex items-center gap-3 bg-bg-sunken px-3.5 py-2.5">
        <span className="flex-1 text-small text-text-muted">{cash ? "ค่าใช้จ่าย ไม่เข้าสต็อก" : "ส่วนที่ขาดไม่ตามต่อ"}</span>
        <span className="text-small text-text-muted">รวม</span>
        <span className="text-body-strong tabular-nums">{formatTHB(draftTotal(form.draft))}</span>
      </div>
    </div>
  );
}
