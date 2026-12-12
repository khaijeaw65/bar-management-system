"use client";

import { Button, Chip } from "@heroui/react";
import type { MenuItem } from "@bar/contracts";
import { cn } from "@/lib/utils/cn";
import { tilePrice } from "@/lib/order/catalog";
import { unavailableLabel } from "../catalog";

function TileContent({
  name,
  status,
  price,
  showClaim,
}: Readonly<{ name: string; status: string | null; price: string; showClaim: boolean }>) {
  if (showClaim) {
    return (
      <span className="flex w-full items-start justify-between gap-1.5">
        <span className="min-w-0 flex-1 truncate text-label">{name}</span>
        <Chip size="sm" color="danger" variant="soft">
          หมด
        </Chip>
      </span>
    );
  }
  return (
    <>
      <span className="line-clamp-2 text-label">{name}</span>
      <span className={cn("text-small tabular-nums", status ? "text-text-faint" : "text-text-accent")}>
        {status ?? price}
      </span>
    </>
  );
}

interface MenuTileProps {
  item: MenuItem;
  count: number;
  locked: boolean;
  canClaim?: boolean;
  disconnected?: boolean;
  onPick: (item: MenuItem) => void;
  onClaim?: (item: MenuItem) => void;
}

export function MenuTile({
  item,
  count,
  locked,
  canClaim = false,
  disconnected = false,
  onPick,
  onClaim,
}: Readonly<MenuTileProps>) {
  const status = unavailableLabel(item);
  const price = tilePrice(item);
  const held = count > 0 ? `, ในตะกร้า ${count}` : "";
  const label = status ? `${item.name} ${status}` : `${item.name} ${price}${held}`;
  const showClaim = canClaim && !item.availableNow && item.unavailableReason === "out_of_stock" && onClaim !== undefined;

  return (
    <li className="relative">
      <button
        type="button"
        data-menu-tile={item.id}
        aria-label={label}
        disabled={locked || status !== null}
        onClick={() => onPick(item)}
        className={cn(
          "relative flex h-24 w-full flex-col items-start justify-between rounded-card border border-line bg-surface-card p-3 text-left shadow-(--shadow-card)",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
          status ? "text-text-faint opacity-50" : "text-text-body",
          count > 0 && !status && "border-line-accent",
        )}
      >
        <TileContent name={item.name} status={status} price={price} showClaim={showClaim} />
        {count > 0 ? (
          <span className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-pill bg-accent text-small text-text-on-accent">
            {count}
          </span>
        ) : null}
      </button>
      {showClaim ? (
        <div className="absolute right-2 bottom-2 left-2">
          <Button size="sm" variant="secondary" fullWidth aria-label={`ยังมีของ — ${item.name}`} isDisabled={locked || disconnected} onPress={() => onClaim(item)}>
            ยังมีของ
          </Button>
        </div>
      ) : null}
    </li>
  );
}
