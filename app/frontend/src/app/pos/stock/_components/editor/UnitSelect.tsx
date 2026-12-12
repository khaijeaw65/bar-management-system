"use client";

import { InventoryUnitSchema, type InventoryUnit } from "@bar/contracts";
import { Description, Label, ListBox, Select } from "@heroui/react";

const UNITS: Array<{ value: InventoryUnit; label: string }> = [
  { value: "ml", label: "ml (มิลลิลิตร)" },
  { value: "piece", label: "ชิ้น" },
  { value: "portion", label: "ที่ (จาน / ชุด)" },
];

// P-14: editable; the server's INVENTORY_UNIT_IN_USE locks it with the hint.
export function UnitSelect({
  value,
  locked,
  onChange,
}: Readonly<{ value: InventoryUnit; locked: boolean; onChange: (unit: InventoryUnit) => void }>) {
  return (
    <Select selectedKey={value} isDisabled={locked} onSelectionChange={(key) => onChange(InventoryUnitSchema.parse(key))}>
      <Label>หน่วยฐาน (สูตรเมนูใช้หน่วยนี้)</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Description>{locked ? "เปลี่ยนหน่วยไม่ได้ — ใช้อยู่ในสูตรเมนู" : "ml สำหรับเครื่องดื่ม · ชิ้น / ที่ สำหรับอาหาร (ไม่ใช้กรัม)"}</Description>
      <Select.Popover>
        <ListBox>
          {UNITS.map((unit) => (
            <ListBox.Item key={unit.value} id={unit.value} textValue={unit.label}>
              {unit.label}
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
