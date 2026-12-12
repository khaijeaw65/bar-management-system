"use client";

import Link from "next/link";
import { useStockItems } from "../_hooks/useStockItems";
import { StockEditor } from "./StockEditor";
import { StockListError } from "./StockListError";
import { StockListSkeleton } from "./StockListSkeleton";

// P-8: no single-item read exists — the item comes from the list query; an id not in it is archived or unknown.
export function StockEditorScreen({ id }: Readonly<{ id?: string }>) {
  const items = useStockItems();

  if (id === undefined) return <StockEditor />;
  if (items.isError) return <StockListError onRetry={() => void items.refetch()} />;
  if (items.isPending) return <StockListSkeleton />;
  const item = items.data.find((candidate) => candidate.id === id);
  if (!item) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <p className="text-text-body">ไม่พบรายการนี้</p>
        <Link href="/pos/stock" className="text-small text-text-accent">
          กลับไปรายการสต็อก
        </Link>
      </div>
    );
  }
  return <StockEditor key={item.id} item={item} />;
}
