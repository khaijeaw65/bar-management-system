"use client";

import { Button, Chip, Label, Radio, RadioGroup } from "@heroui/react";
import type { MenuItem } from "@bar/contracts";
import { useId } from "react";
import { formatTHB } from "@/lib/utils/format";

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
  const hasStockBlocked =
    item.availableNow && item.variants.some((entry) => entry.isAvailable && (entry.blockedBy?.length ?? 0) > 0);

  return (
    <div className="flex flex-col gap-2" data-item-sheet-variants="">
      <RadioGroup aria-labelledby={labelId} value={variantId} onChange={onChange}>
        <Label id={labelId}>ตัวเลือก</Label>
        {item.variants.map((entry) => {
          const stockBlocked = item.availableNow && (entry.blockedBy?.length ?? 0) > 0;
          const isDisabled = !entry.isAvailable || stockBlocked;
          const showClaim = canClaim && stockBlocked && onClaim !== undefined;
          return (
            <div key={entry.id} className="flex items-center justify-between gap-2">
              <Radio value={entry.id} aria-label={`${entry.name} ${formatTHB(entry.price)}`} isDisabled={isDisabled}>
                <Radio.Content aria-label={`${entry.name} ${formatTHB(entry.price)}`}>
                  <Radio.Control>
                    <Radio.Indicator />
                  </Radio.Control>
                  <Label>
                    {entry.name} {formatTHB(entry.price)}
                  </Label>
                </Radio.Content>
              </Radio>
              {stockBlocked ? (
                <div className="flex items-center gap-2">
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
        })}
      </RadioGroup>
      {hasStockBlocked && canClaim ? (
        <p className="text-small text-text-faint">ยังมีของ เปิดขายทั้งเมนู (ทุกตัวเลือกที่หมดเพราะสต็อก)</p>
      ) : null}
    </div>
  );
}
