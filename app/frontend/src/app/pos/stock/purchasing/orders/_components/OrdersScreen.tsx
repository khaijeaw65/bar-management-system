"use client";

import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { ListEmpty, ListError, ListSkeleton } from "../../_components/ListStates";
import { PurchasingNav } from "../../_components/PurchasingNav";
import { useOrderList } from "../_hooks/useOrderList";
import { OrdersTable } from "./OrdersTable";
import { StatusChips } from "./StatusChips";

// po·1 (Screen.dc.html:140-163): chips, สร้างใบสั่งซื้อ, the rows (P-4) or a state, โหลดเพิ่ม.
export function OrdersScreen() {
  const list = useOrderList();
  const router = useRouter();
  const create = (
    <Button size="sm" onPress={() => router.push("/pos/stock/purchasing/orders/new")}>
      <Plus aria-hidden size={16} />
      สร้างใบสั่งซื้อ
    </Button>
  );
  const nothingAtAll = list.counts?.all === 0;

  return (
    <div className="flex flex-col gap-4">
      <PurchasingNav current="orders" />
      <h1 className="sr-only">ใบสั่งซื้อ</h1>
      <div className="flex flex-wrap items-center gap-2">
        <StatusChips status={list.status} counts={list.counts} onChoose={list.choose} />
        <div className="flex-1" />
        {create}
      </div>
      {list.isPending ? <ListSkeleton label="กำลังโหลดใบสั่งซื้อ" /> : null}
      {list.isError ? <ListError title="โหลดใบสั่งซื้อไม่สำเร็จ" onRetry={list.retry} /> : null}
      {nothingAtAll ? (
        <ListEmpty title="ยังไม่มีใบสั่งซื้อ" hint="สร้างใบสั่งซื้อ เลือกผู้ขายและรายการ แล้วส่งข้อความให้เซลส์ทาง LINE">
          {create}
        </ListEmpty>
      ) : null}
      {list.rows && list.rows.length === 0 && !nothingAtAll ? <p className="py-8 text-center text-text-muted">ไม่มีใบสั่งซื้อในสถานะนี้</p> : null}
      {list.rows && list.rows.length > 0 ? <OrdersTable rows={list.rows} /> : null}
      {list.hasMore ? (
        <Button variant="secondary" className="self-center" isPending={list.loadingMore} onPress={list.loadMore}>
          โหลดเพิ่ม
        </Button>
      ) : null}
    </div>
  );
}
