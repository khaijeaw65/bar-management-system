"use client";

import { Button, Chip } from "@heroui/react";
import type { BlockedIngredient } from "@bar/contracts";
import { Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { formatTHB } from "@/lib/utils/format";
import { scaleMoney } from "@/lib/utils/money";
import type { CartLine } from "@/lib/order/cart";
import { QtyStepper } from "./QtyStepper";

function reasonLabel(reason: CartLine["unavailable"]): string {
  return reason === "out_of_window" ? "หมดเวลาโปร" : "หมด";
}

function stockVoidMessage(blockers: readonly BlockedIngredient[]): string {
  if (blockers.length === 0) return "หมด (สต็อก)";
  return `ระบบนับ ${blockers.map((entry) => entry.name).join(", ")} = 0`;
}

function StockVoidRow({
  line,
  detail,
  blockers,
  locked,
  disconnected,
  onClaim,
  onRemove,
}: Readonly<{
  line: CartLine;
  detail: string;
  blockers: readonly BlockedIngredient[];
  locked: boolean;
  disconnected: boolean;
  onClaim: () => void;
  onRemove: () => void;
}>) {
  return (
    <li className="my-2 flex flex-col gap-2 rounded-card border border-status-void-border bg-status-void-bg p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-body-strong">{line.itemName}</span>
            <Chip size="sm" color="danger" variant="soft">
              หมด
            </Chip>
            <Chip size="sm" color="default" variant="soft">
              สต็อก
            </Chip>
          </div>
          {detail ? <p className="text-small text-text-muted">{detail}</p> : null}
          {line.notes ? <p className="text-small text-text-muted">หมายเหตุ: {line.notes}</p> : null}
        </div>
        <span className="text-price text-text-faint line-through tabular-nums">
          {formatTHB(scaleMoney(line.unitPrice, line.quantity))}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-small text-status-void-fg">{stockVoidMessage(blockers)}</span>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            aria-label={`ยังมีของ — ${line.itemName}`}
            isDisabled={locked || disconnected}
            onPress={onClaim}
          >
            ยังมีของ
          </Button>
          <Button size="sm" variant="danger" aria-label={`ลบรายการ ${line.itemName}`} isDisabled={locked} onPress={onRemove}>
            <Trash2 aria-hidden size={14} />
            ลบออก
          </Button>
        </div>
      </div>
    </li>
  );
}

interface CartLineRowProps {
  line: CartLine;
  locked: boolean;
  blockers?: readonly BlockedIngredient[];
  canClaim?: boolean;
  disconnected?: boolean;
  onQty: (quantity: number) => void;
  onRemove: () => void;
  onClaim?: () => void;
}

export function CartLineRow({
  line,
  locked,
  blockers = [],
  canClaim = false,
  disconnected = false,
  onQty,
  onRemove,
  onClaim,
}: Readonly<CartLineRowProps>) {
  const blocked = line.unavailable !== null;
  const detail = [line.variantName, line.modifierLabel].filter((part) => part.length > 0).join(" · ");

  if (line.unavailable === "out_of_stock" && canClaim && onClaim) {
    return (
      <StockVoidRow
        line={line}
        detail={detail}
        blockers={blockers}
        locked={locked}
        disconnected={disconnected}
        onClaim={onClaim}
        onRemove={onRemove}
      />
    );
  }

  return (
    <li className={cn("flex flex-col gap-2 border-b border-line-hairline py-3", blocked && "rounded-card bg-status-void-bg px-3")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={cn(blocked && "line-through")}>{line.itemName}</p>
          {detail ? <p className="text-small text-text-muted">{detail}</p> : null}
          {line.orderedByName ? <p className="text-small text-text-muted">สั่งโดย {line.orderedByName}</p> : null}
          {line.notes ? <p className="text-small text-text-muted">หมายเหตุ: {line.notes}</p> : null}
        </div>
        <span className={cn("text-price tabular-nums", blocked && "line-through")}>
          {formatTHB(scaleMoney(line.unitPrice, line.quantity))}
        </span>
      </div>
      {blocked ? (
        <Chip size="sm" color="danger" variant="soft">
          {reasonLabel(line.unavailable)}
        </Chip>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <QtyStepper value={line.quantity} disabled={locked || blocked} onChange={onQty} />
        <Button isIconOnly className="size-11" size="sm" variant="ghost" aria-label={`ลบรายการ ${line.itemName}`} isDisabled={locked} onPress={onRemove}>
          <X aria-hidden size={16} />
        </Button>
      </div>
    </li>
  );
}
