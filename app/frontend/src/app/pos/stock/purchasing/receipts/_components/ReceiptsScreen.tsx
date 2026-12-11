"use client";

import { PurchasingNav } from "../../_components/PurchasingNav";

// receipts·1 — the list arrives with Step 6 (P-11).
export function ReceiptsScreen() {
  return (
    <div className="flex flex-col gap-4">
      <PurchasingNav current="receipts" />
      <h1 className="sr-only">รับของ / ใบเสร็จ</h1>
    </div>
  );
}
