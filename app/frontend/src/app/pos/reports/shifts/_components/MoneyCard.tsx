import type { ShiftDetail } from "@bar/contracts";
import { MoneyTile } from "@/app/pos/shift/_components/MoneyTile";
import { formatTHB } from "@/lib/utils/format";
import { manualSub } from "../_lib/summary";
import { SummaryCard } from "./SummaryCard";

// ·1 money by confirmation method — the locked snapshot (I-2), the same tiles as POS ① (BRIEF-130).
export function MoneyCard({ detail, window }: Readonly<{ detail: ShiftDetail; window: string }>) {
  const { summary } = detail;
  return (
    <SummaryCard title="เงินในกะ แยกตามช่องทาง" small={window}>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        <MoneyTile label="โอน (ตรวจสลิปแล้ว)" value={formatTHB(summary.transferVerified)} note={null} />
        <MoneyTile label="โอน (ยืนยันเอง)" value={formatTHB(summary.transferManual)} note={manualSub(detail)} tone={summary.manualUnchecked > 0 ? "alert" : "neutral"} />
        <MoneyTile label="เงินสด (ยอดรวมเท่านั้น)" value={formatTHB(summary.cash)} note={null} />
        <MoneyTile label="รวมทั้งกะ" value={formatTHB(summary.total)} note={window} />
      </div>
    </SummaryCard>
  );
}
