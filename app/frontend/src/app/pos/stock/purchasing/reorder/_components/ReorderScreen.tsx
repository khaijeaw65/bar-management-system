"use client";

import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { ListEmpty, ListError, ListSkeleton } from "../../_components/ListStates";
import { PurchasingNav } from "../../_components/PurchasingNav";
import { useReorder } from "../_hooks/useReorder";
import { ReorderBar } from "./ReorderBar";
import { ReorderGroupCard } from "./ReorderGroupCard";

const EMPTY_HINT =
  "ทุกรายการยังเหนือเกณฑ์เตือน และยังไม่มีใครแจ้งของใกล้หมด · สั่งเองได้ที่ ใบสั่งซื้อ › สร้างใบใหม่";

// CD-18 reorder · 1280 ·1–5 & phone · 390 reorder (P-8 .. P-10).
export function ReorderScreen() {
  const state = useReorder();
  const router = useRouter();

  return (
    <div className="flex flex-col gap-4">
      <PurchasingNav current="reorder" />
      <h1 className="sr-only">ต้องสั่ง</h1>
      {state.isPending ? <ListSkeleton label="กำลังโหลดรายการต้องสั่ง" /> : null}
      {state.isError ? <ListError title="โหลดรายการต้องสั่งไม่สำเร็จ" onRetry={state.retry} /> : null}
      {state.isEmpty ? (
        <ListEmpty title="ไม่มีของต้องสั่ง" hint={EMPTY_HINT}>
          <Button size="sm" variant="secondary" onPress={() => router.push("/pos/stock/purchasing/orders/new")}>
            <Plus aria-hidden size={16} />
            สร้างใบสั่งซื้อ
          </Button>
        </ListEmpty>
      ) : null}
      {!state.isPending && !state.isError && !state.isEmpty ? (
        <>
          <ReorderBar count={state.selectedGroupCount} submitting={state.submitting} onSubmit={state.submit} />
          <div className="flex flex-col gap-3">
            {state.groups.map((group, index) => (
              <ReorderGroupCard key={group.key} group={group} total={state.groupTotal(index)} state={state} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
