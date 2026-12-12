import { cn } from "@/lib/utils/cn";
import type { VarianceRowView } from "../_lib/variance-view";

const head = "border-b border-line px-3 py-2 text-label text-text-muted";
const cell = "border-b border-line px-3 py-2.5 text-right tabular-nums";

interface VarianceTableProps {
  rows: VarianceRowView[];
  differing: number;
  total: string;
  totalNegative: boolean;
}

// count · 1280 ·4: รายการ · นับได้ · ในระบบ · ต่าง · มูลค่า, then the total of the lines that differ.
export function VarianceTable({ rows, differing, total, totalNegative }: Readonly<VarianceTableProps>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="ผลต่าง" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={`${head} text-left`}>รายการ</th>
            {["นับได้", "ในระบบ", "ต่าง", "มูลค่า"].map((label) => (
              <th key={label} scope="col" className={`${head} w-40 text-right`}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="border-b border-line px-3 py-2.5 text-left text-body-strong">{row.name}</th>
              <td className={cell}>{row.counted}</td>
              <td className={`${cell} text-text-muted`}>{row.system}</td>
              <td className={cn(cell, "text-body-strong", row.negative ? "text-text-danger" : "text-text-muted")}>{row.diff}</td>
              <td className={cn(cell, row.negative ? "text-text-danger" : "text-text-muted")}>{row.value}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-bg-sunken">
            <th scope="row" className="px-3 py-2.5 text-left text-body-strong">รวม {differing} รายการที่ต่าง</th>
            <td colSpan={3} />
            <td className={cn("px-3 py-2.5 text-right text-body-strong tabular-nums", totalNegative && "text-text-danger")}>{total}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
