"use client";

import type { PnlItem } from "@bar/contracts";
import { Info } from "lucide-react";
import { useState } from "react";
import { InfoLine } from "../../_components/InfoLine";
import { shownItems, type ItemSort, type RecipeFilter } from "../_lib/items-view";
import { ItemsFilters } from "./ItemsFilters";
import { ItemsTable } from "./ItemsTable";

// AC 6: chips and sort, the table, and the footnote counting what is shown.
export function ItemsReport({ items, span }: Readonly<{ items: readonly PnlItem[]; span: string }>) {
  const [filter, setFilter] = useState<RecipeFilter>("all");
  const [sort, setSort] = useState<ItemSort>("profit");
  const rows = shownItems(items, filter, sort);

  return (
    <>
      <ItemsFilters items={items} filter={filter} sort={sort} onFilter={setFilter} onSort={setSort} />
      <InfoLine icon={Info}>
        ต้นทุน = ต้นทุนที่ล็อกตอนตัดสต็อก (สูตร × ต้นทุนเฉลี่ย ณ เวลาสั่ง) · เมนูที่ไม่มีสูตรไม่มีต้นทุน จึงไม่คำนวณ margin
      </InfoLine>
      <ItemsTable rows={rows} />
      <p className="text-small text-text-faint">
        {`แสดง ${rows.length} จาก ${items.length} เมนูที่ขายใน${span} · รวมทุกเมนู = รายได้และต้นทุนขายในหน้า P&L ช่วงเดียวกัน`}
      </p>
    </>
  );
}
