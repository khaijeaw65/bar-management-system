"use client";

import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { StockSearch } from "./StockSearch";

export function StockToolbar({ query, onQuery }: Readonly<{ query: string; onQuery: (value: string) => void }>) {
  const router = useRouter();

  return (
    <div className="flex items-center justify-between gap-3">
      <StockSearch query={query} onQuery={onQuery} />
      <Button onPress={() => router.push("/pos/stock/new")}>
        <Plus size={16} aria-hidden />
        เพิ่มรายการ
      </Button>
    </div>
  );
}
