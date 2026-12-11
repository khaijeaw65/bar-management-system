"use client";

import type { InventoryItem } from "@bar/contracts";
import { ListBox, Modal, SearchField } from "@heroui/react";
import { useState } from "react";
import { UNIT_WORDS } from "@/lib/stock/quantity";

const optionLabel = (item: InventoryItem) => `${item.name} · ${item.category === "C" ? "ไม่นับ" : UNIT_WORDS[item.unit]}`;

// menu-recipe·2: active items with their unit, searchable; items already on this option are not offered again.
export function RecipePicker({
  items,
  taken,
  onPick,
  onClose,
}: Readonly<{ items: InventoryItem[]; taken: ReadonlySet<string>; onPick: (item: InventoryItem) => void; onClose: () => void }>) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const offered = items.filter((item) => !taken.has(item.id) && item.name.toLowerCase().includes(needle));

  return (
    <Modal.Backdrop isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal.Container size="sm">
        <Modal.Dialog>
          <div className="flex flex-col gap-3">
            <Modal.Heading className="text-heading">เลือกรายการสต็อก</Modal.Heading>
            <SearchField aria-label="ค้นหารายการสต็อก" value={query} onChange={setQuery} autoFocus>
              <SearchField.Group>
                <SearchField.SearchIcon />
                <SearchField.Input placeholder="ค้นหารายการสต็อก" />
              </SearchField.Group>
            </SearchField>
            <ListBox
              aria-label="รายการสต็อก"
              className="max-h-72 overflow-y-auto"
              renderEmptyState={() => <p className="p-3 text-small text-text-muted">ไม่พบรายการที่ค้นหา</p>}
              onAction={(key) => {
                const picked = offered.find((item) => item.id === key);
                if (picked) onPick(picked);
              }}
            >
              {offered.map((item) => (
                <ListBox.Item key={item.id} id={item.id} textValue={optionLabel(item)}>
                  {optionLabel(item)}
                </ListBox.Item>
              ))}
            </ListBox>
          </div>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
