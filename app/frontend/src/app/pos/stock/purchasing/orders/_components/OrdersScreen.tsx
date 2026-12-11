"use client";

import { PurchasingNav } from "../../_components/PurchasingNav";

// po·1 — the list arrives with Step 4 (P-4).
export function OrdersScreen() {
  return (
    <div className="flex flex-col gap-4">
      <PurchasingNav current="orders" />
      <h1 className="sr-only">ใบสั่งซื้อ</h1>
    </div>
  );
}
