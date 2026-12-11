"use client";

import { SearchField } from "@heroui/react";

export function StockSearch({ query, onQuery }: Readonly<{ query: string; onQuery: (value: string) => void }>) {
  return (
    <SearchField aria-label="ค้นหารายการสต็อก" value={query} onChange={onQuery} className="max-w-xs flex-1">
      <SearchField.Group>
        <SearchField.SearchIcon />
        <SearchField.Input placeholder="ค้นหารายการสต็อก" />
      </SearchField.Group>
    </SearchField>
  );
}
