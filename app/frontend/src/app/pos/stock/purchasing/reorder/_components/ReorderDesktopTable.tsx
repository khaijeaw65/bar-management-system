"use client";

import { cn } from "@/lib/utils/cn";
import type { ReorderGroup } from "../../_lib/reorder";
import type { ReorderState } from "../_hooks/useReorder";
import { ReorderDesktopRow } from "./ReorderDesktopRow";

interface ReorderDesktopTableProps {
  group: ReorderGroup;
  state: ReorderState;
}

const head = "border-b border-line px-2.5 py-2 text-left text-label text-text-muted";

// Fixed table layout so long Thai item names truncate cleanly at 1024 × 768 without horizontal overflow (AC 11).
export function ReorderDesktopTable({ group, state }: Readonly<ReorderDesktopTableProps>) {
  return (
    <table aria-label={group.name} className="w-full table-fixed border-collapse">
      <thead>
        <tr>
          <th scope="col" className={cn(head, "w-11")}><span className="sr-only">เลือก</span></th>
          <th scope="col" className={head}>รายการ</th>
          <th scope="col" className={cn(head, "w-48")}>เหลือ</th>
          <th scope="col" className={head}>ที่มา</th>
          <th scope="col" className={cn(head, "w-40")}>สั่ง</th>
          <th scope="col" className={cn(head, "w-28 text-right")}>≈ ราคา</th>
        </tr>
      </thead>
      <tbody>
        {group.rows.map((item) => (
          <ReorderDesktopRow key={item.inventoryItemId} item={item} isUnassigned={group.isUnassigned} state={state} />
        ))}
      </tbody>
    </table>
  );
}
