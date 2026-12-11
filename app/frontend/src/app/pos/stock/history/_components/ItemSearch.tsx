"use client";

import type { StockListItem } from "@bar/contracts";
import { ComboBox, Input, ListBox } from "@heroui/react";
import { useState } from "react";

interface ItemSearchProps {
  items: readonly StockListItem[];
  itemId: string | null;
  onItem: (itemId: string | null) => void;
}

// P-9: a combobox over the stock list names (substring, case-insensitive). Picking sets itemId, clearing removes
// it; Escape clears the typed query only.
export function ItemSearch({ items, itemId, onItem }: Readonly<ItemSearchProps>) {
  const [query, setQuery] = useState(() => items.find((item) => item.id === itemId)?.name ?? "");

  return (
    <ComboBox
      aria-label="ค้นหารายการสต็อก"
      className="w-full md:w-64"
      items={items}
      selectedKey={itemId}
      inputValue={query}
      onInputChange={setQuery}
      onSelectionChange={(key) => onItem(key === null ? null : String(key))}
      defaultFilter={(text, input) => text.toLowerCase().includes(input.trim().toLowerCase())}
    >
      <ComboBox.InputGroup>
        <Input
          placeholder="ค้นหารายการสต็อก"
          className="border border-line bg-surface-input"
          onKeyDown={(event) => {
            if (event.key === "Escape") setQuery("");
          }}
        />
        <ComboBox.Trigger />
      </ComboBox.InputGroup>
      <ComboBox.Popover>
        <ListBox>
          {(item: StockListItem) => (
            <ListBox.Item id={item.id} textValue={item.name}>
              {item.name}
            </ListBox.Item>
          )}
        </ListBox>
      </ComboBox.Popover>
    </ComboBox>
  );
}
