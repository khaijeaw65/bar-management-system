"use client";

import { Button, FieldError, Input, TextField } from "@heroui/react";
import { Trash2, TriangleAlert } from "lucide-react";
import { UNIT_WORDS } from "@/lib/stock/quantity";
import type { RecipeLineDraft } from "../../_lib/recipe";

export function RecipeLine({
  line,
  error,
  onQuantity,
  onRemove,
}: Readonly<{ line: RecipeLineDraft; error?: string; onQuantity: (quantity: string) => void; onRemove: () => void }>) {
  return (
    <li className="flex items-start gap-2 border-b border-line-hairline py-2">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body text-text-body">{line.name}</span>
        {line.isActive ? null : (
          <span className="flex items-center gap-1 text-small text-warning-fg">
            <TriangleAlert size={14} aria-hidden />
            ปิดใช้งานแล้ว — บรรทัดนี้ไม่ตัดสต็อก
          </span>
        )}
      </div>
      {line.category === "C" ? (
        <span className="shrink-0 rounded-full bg-status-neutral-bg px-2 py-0.5 text-label text-status-neutral-fg">C · ไม่นับ</span>
      ) : (
        <TextField aria-label="จำนวนที่ใช้" value={line.quantity} isInvalid={error !== undefined} inputMode="decimal" onChange={onQuantity} className="w-32 shrink-0">
          <div className="flex items-center gap-2">
            <Input placeholder="0" className="w-20 min-w-0" />
            <span className="shrink-0 text-small text-text-muted">{UNIT_WORDS[line.unit]}</span>
          </div>
          {error ? <FieldError>{error}</FieldError> : null}
        </TextField>
      )}
      <Button isIconOnly variant="ghost" aria-label="ลบบรรทัดนี้" onPress={onRemove}>
        <Trash2 size={16} aria-hidden />
      </Button>
    </li>
  );
}
