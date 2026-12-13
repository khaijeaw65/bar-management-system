import Link from "next/link";
import { thb } from "../_lib/money";

// AC 1 · P-9: the loss total only — `/pnl` has no split by kind; the stock page has it.
export function LossCard({ loss }: Readonly<{ loss: string }>) {
  return (
    <section aria-label="สูญหาย" className="flex flex-col gap-1 rounded-card border border-line-hairline bg-surface-card p-4">
      <h2 className="text-body-strong">สูญหาย (จากการนับสต็อก)</h2>
      <span className="text-title tabular-nums">{thb(loss)}</span>
      <Link href="/pos/stock/loss" className="text-small text-text-accent">ดูหน้าสูญหาย ›</Link>
    </section>
  );
}
