"use client";

import { Button, Chip } from "@heroui/react";
import type { MenuItem, MenuItemVariant } from "@bar/contracts";
import { useId } from "react";
import { cn } from "@/lib/utils/cn";
import { formatTHB } from "@/lib/utils/format";

function VariantOptionRow({
  item,
  entry,
  groupName,
  checked,
  canClaim,
  disconnected,
  onSelect,
  onClaim,
}: Readonly<{
  item: MenuItem;
  entry: MenuItemVariant;
  groupName: string;
  checked: boolean;
  canClaim: boolean;
  disconnected: boolean;
  onSelect: () => void;
  onClaim?: (item: MenuItem) => void;
}>) {
  const stockBlocked = item.availableNow && (entry.blockedBy?.length ?? 0) > 0;
  const isDisabled = !entry.isAvailable || stockBlocked;
  const showClaim = canClaim && stockBlocked && onClaim !== undefined;

  return (
    <div
      className={cn(
        "flex min-h-13 items-center justify-between gap-2 rounded-btn border px-3.5 py-2",
        checked ? "border-line-accent bg-accent-soft" : "border-line bg-surface-raised",
      )}
    >
      <label className={cn("flex min-w-0 flex-1 items-center gap-2.5", isDisabled ? "cursor-not-allowed opacity-55" : "cursor-pointer")}>
        <input
          type="radio"
          name={groupName}
          value={entry.id}
          checked={checked}
          disabled={isDisabled}
          onChange={onSelect}
          className="size-4 shrink-0 accent-accent"
        />
        <span className="min-w-0 flex-1 truncate text-body">{entry.name}</span>
        {stockBlocked ? null : <span className="text-body text-text-muted tabular-nums">{formatTHB(entry.price)}</span>}
      </label>
      {stockBlocked ? (
        <div className="flex shrink-0 items-center gap-2">
          <Chip size="sm" color="danger" variant="soft">
            หมด
          </Chip>
          {showClaim ? (
            <Button
              size="sm"
              variant="secondary"
              aria-label={`ยังมีของ — ${item.name}`}
              isDisabled={disconnected}
              onPress={() => onClaim(item)}
            >
              ยังมีของ
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface ItemVariantPickerProps {
  item: MenuItem;
  variantId: string;
  canClaim: boolean;
  disconnected: boolean;
  onChange: (variantId: string) => void;
  onClaim?: (item: MenuItem) => void;
}

export function ItemVariantPicker({
  item,
  variantId,
  canClaim,
  disconnected,
  onChange,
  onClaim,
}: Readonly<ItemVariantPickerProps>) {
  const labelId = useId();
  const groupName = useId();
  const hasStockBlocked =
    item.availableNow && item.variants.some((entry) => entry.isAvailable && (entry.blockedBy?.length ?? 0) > 0);

  return (
    <div className="flex flex-col gap-2" data-item-sheet-variants="">
      <span id={labelId} className="text-label text-text-muted">
        ตัวเลือก
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className="flex flex-col gap-2">
        {item.variants.map((entry) => (
          <VariantOptionRow
            key={entry.id}
            item={item}
            entry={entry}
            groupName={groupName}
            checked={variantId === entry.id}
            canClaim={canClaim}
            disconnected={disconnected}
            onSelect={() => onChange(entry.id)}
            onClaim={onClaim}
          />
        ))}
      </div>
      {hasStockBlocked && canClaim ? (
        <p className="text-small text-text-faint">ยังมีของ เปิดขายทั้งเมนู (ทุกตัวเลือกที่หมดเพราะสต็อก)</p>
      ) : null}
    </div>
  );
}
