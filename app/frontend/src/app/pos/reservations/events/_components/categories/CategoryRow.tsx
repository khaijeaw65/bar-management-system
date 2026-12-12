"use client";

import type { EventCategory } from "@bar/contracts";
import { Button } from "@heroui/react";
import { ArrowDown, ArrowUp, GripVertical, Pencil } from "lucide-react";
import { useState } from "react";
import { Button as DragHandle } from "react-aria-components";
import { cn } from "@/lib/utils/cn";
import { MenuSwitch } from "../../../../menu/_components/MenuSwitch";
import type { CategoryActions } from "../../_hooks/useCategoryActions";
import { EventBadge } from "../EventBadge";
import { RenameField } from "./RenameField";

interface CategoryRowProps {
  category: EventCategory;
  count: number;
  first: boolean;
  last: boolean;
  actions: CategoryActions;
  onMove: (direction: -1 | 1) => void;
}

// cms·9: handle and arrows, name with its event count, status, rename, active switch.
export function CategoryRow({ category, count, first, last, actions, onMove }: Readonly<CategoryRowProps>) {
  const [renaming, setRenaming] = useState(false);
  const { name, isActive } = category;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <DragHandle slot="drag" aria-label={`ลากเพื่อย้าย ${name}`} className="cursor-grab text-text-muted">
        <GripVertical size={16} aria-hidden />
      </DragHandle>
      <Button isIconOnly size="sm" variant="ghost" aria-label={`ย้าย ${name} ขึ้น`} isDisabled={first || actions.busy} onPress={() => onMove(-1)}>
        <ArrowUp size={14} aria-hidden />
      </Button>
      <Button isIconOnly size="sm" variant="ghost" aria-label={`ย้าย ${name} ลง`} isDisabled={last || actions.busy} onPress={() => onMove(1)}>
        <ArrowDown size={14} aria-hidden />
      </Button>
      <div className={cn("min-w-24 flex-1", !isActive && "text-text-faint")}>
        {renaming ? (
          <RenameField name={name} onRename={(next) => actions.rename(category.id, next)} onDone={() => setRenaming(false)} />
        ) : (
          <div className="font-semibold break-words">{name}</div>
        )}
        <div className="text-small tabular-nums text-text-muted">{count} อีเวนต์</div>
      </div>
      <EventBadge badge={isActive ? { label: "ใช้งาน", tone: "success" } : { label: "ปิดใช้", tone: "neutral" }} />
      <Button isIconOnly size="sm" variant="ghost" aria-label={`เปลี่ยนชื่อ ${name}`} onPress={() => setRenaming(true)}>
        <Pencil size={16} aria-hidden />
      </Button>
      <MenuSwitch hideLabel label={`ใช้งาน ${name}`} isSelected={isActive} onChange={(next) => actions.setActive(category.id, next)} />
    </div>
  );
}
