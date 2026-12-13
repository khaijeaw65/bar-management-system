"use client";

import type { ExpenseCategory } from "@bar/contracts";
import { Dropdown } from "@heroui/react";
import { Ellipsis, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";

export type CategoryAction = "rename" | "toggle" | "delete";

interface CategoryMenuProps {
  category: ExpenseCategory;
  onAction: (action: CategoryAction, category: ExpenseCategory) => void;
}

// recurring·6 (CA.menu): เปลี่ยนชื่อ · ปิดใช้ (เปิดใช้ when inactive) · ลบหมวด. The system row has none (PS5).
export function CategoryMenu({ category, onAction }: Readonly<CategoryMenuProps>) {
  const toggleLabel = category.isActive ? "ปิดใช้" : "เปิดใช้";
  return (
    <Dropdown.Root>
      <Dropdown.Trigger aria-label={`เมนู ${category.name} (เปลี่ยนชื่อ · ${toggleLabel} · ลบ)`} className="inline-flex size-9 items-center justify-center rounded-full hover:bg-surface-press">
        <Ellipsis aria-hidden size={18} />
      </Dropdown.Trigger>
      <Dropdown.Popover>
        <Dropdown.Menu>
          <Dropdown.Item textValue="เปลี่ยนชื่อ" onAction={() => onAction("rename", category)}>
            <Pencil aria-hidden size={16} />เปลี่ยนชื่อ
          </Dropdown.Item>
          <Dropdown.Item textValue={toggleLabel} onAction={() => onAction("toggle", category)}>
            {category.isActive ? <EyeOff aria-hidden size={16} /> : <Eye aria-hidden size={16} />}
            {toggleLabel}
          </Dropdown.Item>
          <Dropdown.Item textValue="ลบหมวด" className="text-danger" onAction={() => onAction("delete", category)}>
            <Trash2 aria-hidden size={16} />ลบหมวด
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  );
}
