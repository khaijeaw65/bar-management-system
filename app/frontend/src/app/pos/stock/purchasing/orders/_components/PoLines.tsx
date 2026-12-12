"use client";

import type { StockListItem } from "@bar/contracts";
import { formatTHB } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { Picker } from "../../_components/Picker";
import { lineTotal, sumMoney } from "../../_lib/money";
import type { PoEditorState } from "../_hooks/usePoEditor";
import { PoLineRow } from "./PoLineRow";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";

interface PoLinesProps {
  editor: PoEditorState;
  items: StockListItem[];
  readOnly: boolean;
}

// Board PE table: lines, เพิ่มรายการ (items not on the PO yet), รวม, and the price hint (P-5, P-12).
export function PoLines({ editor, items, readOnly }: Readonly<PoLinesProps>) {
  const { lines } = editor.draft;
  const totals = lines.map((line) => lineTotal(line.qty, line.price)).filter((total) => total !== null);
  const used = new Set(lines.map((line) => line.inventoryItemId));
  const options = items.filter((item) => !used.has(item.id)).map((item) => ({ id: item.id, label: item.name }));
  const error = editor.tried ? editor.check.lines : null;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="overflow-x-auto rounded-card bg-surface-card">
        <table aria-label="รายการในใบสั่งซื้อ" className="w-full table-fixed border-collapse">
          <thead>
            <tr>
              <th scope="col" className={head}>รายการ</th>
              <th scope="col" className={cn(head, "w-36")}>จำนวน</th>
              <th scope="col" className={cn(head, "w-28")}>= สต็อก</th>
              <th scope="col" className={cn(head, "w-40")}>ราคา / หน่วยซื้อ</th>
              <th scope="col" className={cn(head, "w-32 text-right")}>รวม</th>
              <th scope="col" className={cn(head, "w-12")}><span className="sr-only">ลบ</span></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <PoLineRow key={line.inventoryItemId} line={line} editor={editor} readOnly={readOnly} />
            ))}
          </tbody>
        </table>
        <div className="flex items-center gap-3 bg-bg-sunken px-3 py-2">
          {readOnly ? null : <Picker label="เพิ่มรายการ" asAction value={null} options={options} onPick={(id) => {
            const item = items.find((entry) => entry.id === id);
            if (item) editor.addItem(item);
          }} />}
          <span className="flex-1 text-right text-small text-text-muted">รวม</span>
          <span className="w-32 text-right text-body-strong tabular-nums">{formatTHB(sumMoney(totals))}</span>
          <span className="w-12" />
        </div>
      </div>
      {error ? <p className="text-small text-text-danger">{error}</p> : null}
      <p className="text-small text-text-muted">ราคาตั้งต้นจากต้นทุนเฉลี่ย · ราคาจริงกรอกตอนรับของ</p>
    </div>
  );
}
