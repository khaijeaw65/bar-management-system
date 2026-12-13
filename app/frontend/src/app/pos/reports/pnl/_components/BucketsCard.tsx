import type { PnlFigures } from "@bar/contracts";
import { thb } from "../_lib/money";

// AC 1 · P-9 (board `buckets`): every order line is in exactly one bucket; a returned line never cost anything.
export function BucketsCard({ figures }: Readonly<{ figures: PnlFigures }>) {
  const { soldLines, compLines, wasteLines, returnedLines } = figures.buckets;
  const buckets = [
    { label: "ขาย", rule: "ต้นทุนขาย", lines: soldLines, cost: figures.costSold },
    { label: "คอมพ์", rule: "นับที่ราคาทุน ไม่นับรายได้", lines: compLines, cost: figures.comps },
    { label: "ของเสีย", rule: "ยกเลิกหลังเสิร์ฟ — ราคาทุน", lines: wasteLines, cost: figures.waste },
    { label: "คืน", rule: "ยกเลิกก่อนทำ — ไม่มีต้นทุน", lines: returnedLines, cost: "0.00" },
  ];
  return (
    <section aria-label="บรรทัดออเดอร์" className="flex flex-col gap-2 rounded-card border border-line-hairline bg-surface-card p-4">
      <h2 className="text-body-strong">บรรทัดออเดอร์</h2>
      <ul className="flex flex-col">
        {buckets.map((bucket) => (
          <li key={bucket.label} className="flex items-center justify-between gap-3 border-t border-line-hairline py-2">
            <span className="flex min-w-0 flex-col">
              <span>{bucket.label}</span>
              <span className="text-small text-text-faint">{bucket.rule}</span>
            </span>
            <span className="flex flex-col items-end whitespace-nowrap tabular-nums">
              <span>{thb(bucket.cost)}</span>
              <span className="text-small text-text-faint">{`${bucket.lines.toLocaleString("en-US")} บรรทัด`}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
