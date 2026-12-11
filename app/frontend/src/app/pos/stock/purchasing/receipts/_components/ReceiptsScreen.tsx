"use client";

import { Button } from "@heroui/react";
import { Store } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { ListEmpty, ListError, ListSkeleton } from "../../_components/ListStates";
import { PurchasingNav } from "../../_components/PurchasingNav";
import { useReceiptActions } from "../_hooks/useReceiptActions";
import { useReceiptList } from "../_hooks/useReceiptList";
import { ReceiptChips } from "./ReceiptChips";
import { ReceiptDialogs } from "./ReceiptDialogs";
import { ReceiptsTable } from "./ReceiptsTable";

// receipts·1–6 (Screen.dc.html:257-287): chips, ซื้อหน้าร้าน, rows (P-11) or a state, โหลดเพิ่ม, the dialogs.
export function ReceiptsScreen() {
  const router = useRouter();
  const list = useReceiptList();
  const actions = useReceiptActions();
  const freshId = useSearchParams().get("new");
  const cashBuy = (
    <Button size="sm" onPress={() => router.push("/pos/stock/purchasing/receipts/cash-buy")}>
      <Store aria-hidden size={16} />
      ซื้อหน้าร้าน
    </Button>
  );
  const nothingAtAll = list.counts?.all === 0;

  return (
    <div className="flex flex-col gap-4">
      <PurchasingNav current="receipts" />
      <h1 className="sr-only">รับของ / ใบเสร็จ</h1>
      <div className="flex flex-wrap items-center gap-2">
        <ReceiptChips filter={list.filter} counts={list.counts} onChoose={list.choose} />
        <div className="flex-1" />
        {cashBuy}
      </div>
      {list.isPending ? <ListSkeleton label="กำลังโหลดใบรับของ" /> : null}
      {list.isError ? <ListError title="โหลดใบรับของไม่สำเร็จ" onRetry={list.retry} /> : null}
      {nothingAtAll ? (
        <ListEmpty title="ยังไม่มีใบรับของ" hint="รับของจากใบสั่งซื้อ หรือบันทึก ซื้อหน้าร้าน — ต้นทุนจริงจะเข้าสต็อกและ P&L">{cashBuy}</ListEmpty>
      ) : null}
      {list.rows && list.rows.length === 0 && !nothingAtAll ? <p className="py-8 text-center text-text-muted">ไม่มีใบรับในตัวกรองนี้</p> : null}
      {list.rows && list.rows.length > 0 ? (
        <ReceiptsTable rows={list.rows} today={list.today} freshId={freshId} onPay={actions.askPay} onCancel={actions.askCancel} />
      ) : null}
      {list.hasMore ? (
        <Button variant="secondary" className="self-center" isPending={list.loadingMore} onPress={list.loadMore}>
          โหลดเพิ่ม
        </Button>
      ) : null}
      <ReceiptDialogs actions={actions} today={list.today} />
    </div>
  );
}
