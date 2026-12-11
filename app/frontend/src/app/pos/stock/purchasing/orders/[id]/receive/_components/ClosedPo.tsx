import Link from "next/link";

// PG1 up front: a received / closed_short / cancelled PO opened by URL has nothing left to receive.
export function ClosedPo({ id, poNo }: Readonly<{ id: string; poNo: string }>) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-title">ใบสั่งซื้อนี้ปิดแล้ว</h1>
      <p className="text-text-muted">{poNo} รับของไม่ได้อีก</p>
      <Link href={`/pos/stock/purchasing/orders/${id}`} className="text-text-accent underline">
        กลับไป {poNo}
      </Link>
    </div>
  );
}
