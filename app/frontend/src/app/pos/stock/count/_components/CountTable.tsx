import { CircleCheck, CircleDashed } from "lucide-react";
import type { useCountSheet } from "../_hooks/useCountSheet";
import { entryOf, type SheetRow } from "../_lib/count-sheet";
import { ContainersField, RestField } from "./CountRowFields";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";
const cell = "border-b border-line px-3 py-2.5 align-top";

// count · 1280 ·1–3: รายการ · ภาชนะ · นับได้ · เศษที่เปิดอยู่ · done icon.
export function CountTable({ rows, sheet }: Readonly<{ rows: SheetRow[]; sheet: ReturnType<typeof useCountSheet> }>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="นับสต็อก" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={head}>รายการ</th>
            <th scope="col" className={`${head} w-36`}>ภาชนะ</th>
            <th scope="col" className={`${head} w-52`}>นับได้ (ภาชนะเต็ม)</th>
            <th scope="col" className={`${head} w-52`}>เศษที่เปิดอยู่</th>
            <th scope="col" className={`${head} w-12`}>
              <span className="sr-only">กรอกแล้ว</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const props = {
              row,
              entry: entryOf(sheet.entries, row.item.id),
              check: sheet.check.rows.get(row.item.id),
              onChange: (field: "containers" | "rest", value: string) => sheet.change(row.item.id, field, value),
            };
            const done = props.check?.counted !== null && props.check?.counted !== undefined;
            return (
              <tr key={row.item.id}>
                <th scope="row" className={`${cell} text-left`}>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-body-strong">{row.item.name}</span>
                    <span className="text-small font-normal text-text-muted">{row.category}</span>
                  </span>
                </th>
                <td className={`${cell} text-small text-text-muted`}>{row.container}</td>
                <td className={cell}><ContainersField {...props} /></td>
                <td className={cell}><RestField {...props} /></td>
                <td className={`${cell} text-center`}>
                  {done ? <CircleCheck aria-label="กรอกแล้ว" className="size-4 text-success-fg" /> : <CircleDashed aria-hidden className="size-4 text-text-faint" />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
