"use client";

import { Label, ListBox, Select } from "@heroui/react";
import { useEventCategories } from "../../_hooks/useEventCategories";

const NONE = "none";

// AC 14: active categories in their order; the chosen one stays listed after it is switched off.
export function CategoryField({ value, onChange }: Readonly<{ value: string | null; onChange: (id: string | null) => void }>) {
  const categories = useEventCategories();
  const listed = (categories.data ?? []).filter((category) => category.isActive || category.id === value);
  const options = [
    { id: NONE, label: "ไม่มีหมวด" },
    ...listed.map((category) => ({ id: category.id, label: category.isActive ? category.name : `${category.name} (ปิดใช้)` })),
  ];

  return (
    <Select variant="secondary" selectedKey={value === null ? NONE : value} onSelectionChange={(key) => onChange(key === null || key === NONE ? null : String(key))}>
      <Label>หมวด (แสดงบนหน้าเว็บ)</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map((option) => (
            <ListBox.Item key={option.id} id={option.id} textValue={option.label}>
              {option.label}
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
