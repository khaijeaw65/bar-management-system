"use client";

import { Button, Label, ListBox, Select } from "@heroui/react";
import { useEventCategories } from "../../_hooks/useEventCategories";

const NONE = "none";

interface CategoryFieldProps {
  value: string | null;
  onChange: (id: string | null) => void;
  onManage: () => void;
}

// AC 14: active categories in their order; the chosen one stays listed after it is switched off.
export function CategoryField({ value, onChange, onManage }: Readonly<CategoryFieldProps>) {
  const categories = useEventCategories();
  const listed = (categories.data ?? []).filter((category) => category.isActive || category.id === value);
  const options = [
    { id: NONE, label: "ไม่มีหมวด" },
    ...listed.map((category) => ({ id: category.id, label: category.isActive ? category.name : `${category.name} (ปิดใช้)` })),
  ];

  return (
    <div className="flex flex-col items-start gap-1">
      <Select className="w-full" variant="secondary" selectedKey={value === null ? NONE : value} onSelectionChange={(key) => onChange(key === null || key === NONE ? null : String(key))}>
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
      <Button variant="ghost" size="sm" className="text-text-accent" onPress={onManage}>
        จัดการหมวดอีเวนต์
      </Button>
    </div>
  );
}
