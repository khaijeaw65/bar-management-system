"use client";

import { Button, SearchField } from "@heroui/react";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";

export function StockToolbar({ query, onQuery }: Readonly<{ query: string; onQuery: (value: string) => void }>) {
  const router = useRouter();

  return (
    <div className="flex items-center justify-between gap-3">
      <SearchField aria-label="ค้นหารายการสต็อก" value={query} onChange={onQuery} className="max-w-xs flex-1">
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder="ค้นหารายการสต็อก" />
        </SearchField.Group>
      </SearchField>
      <Button onPress={() => router.push("/pos/stock/new")}>
        <Plus size={16} aria-hidden />
        เพิ่มรายการ
      </Button>
    </div>
  );
}
