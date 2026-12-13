import type { VisitDetail } from "@bar/contracts";
import { formatTHB } from "@/lib/utils/format";
import { hasChange, type DepositView } from "./deposit";
import { lineCount } from "./payment";

function Row({ label, value, accent }: Readonly<{ label: string; value: string; accent?: boolean }>) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-text-muted">{label}</dt>
      <dd className={accent ? "text-pos-total text-text-accent tabular-nums" : "tabular-nums"}>{value}</dd>
    </div>
  );
}

/** Today's five rows; a usable deposit adds หักมัดจำ and moves the accent to what staff collect or give back (P-2). */
export function CheckoutSummary({ visit, deposit }: Readonly<{ visit: VisitDetail; deposit: DepositView | null }>) {
  return (
    <dl className="flex flex-col gap-1">
      <Row label="โต๊ะ" value={visit.seatLabel} />
      <Row label="รายการ" value={String(lineCount(visit))} />
      <Row label="ยอดรวม" value={formatTHB(visit.bill.total)} />
      <Row label="ชำระแล้ว" value={formatTHB(visit.bill.paid)} />
      <Row label="คงเหลือ" value={formatTHB(visit.bill.remaining)} accent={!deposit} />
      {deposit ? <DepositRows deposit={deposit} /> : null}
    </dl>
  );
}

function DepositRows({ deposit }: Readonly<{ deposit: DepositView }>) {
  return (
    <>
      <Row label="หักมัดจำ" value={`−${formatTHB(deposit.amount)}`} />
      {hasChange(deposit) ? <Row label="คืนลูกค้า" value={formatTHB(deposit.change)} accent /> : <Row label="ชำระเพิ่ม" value={formatTHB(deposit.rest)} accent />}
    </>
  );
}
