"use client";

import { Button } from "@heroui/react";
import { formatTHB } from "@/lib/utils/format";
import type { CartState } from "@/lib/order/cart";

interface CartFooterProps {
  total: string;
  pending: boolean;
  sendDisabled: boolean;
  blocked: boolean;
  notice: CartState["notice"];
  onSend: () => void;
  onLeave: () => void;
}

export function CartFooter({
  total,
  pending,
  sendDisabled,
  blocked,
  notice,
  onSend,
  onLeave,
}: Readonly<CartFooterProps>) {
  return (
    <footer className="flex flex-col gap-3 px-5 py-4 shadow-(--shadow-sheet)">
      <p className="flex items-baseline justify-between">
        <span className="text-text-muted">รวม</span>
        <span className="text-pos-total text-text-accent tabular-nums">{formatTHB(total)}</span>
      </p>
      {notice === "reused" ? (
        <Button size="lg" fullWidth onPress={onLeave}>
          กลับไปที่โต๊ะ
        </Button>
      ) : null}
      {notice === "network" && !blocked ? (
        <Button size="lg" fullWidth isPending={pending} onPress={onSend}>
          ส่งอีกครั้ง
        </Button>
      ) : null}
      {notice === "network" ? (
        <Button size="lg" fullWidth variant="secondary" onPress={onLeave}>
          ทิ้งตะกร้า
        </Button>
      ) : null}
      {notice === null ? (
        <Button data-pos-send="" size="lg" fullWidth isPending={pending} isDisabled={sendDisabled} onPress={onSend}>
          ส่งออเดอร์
        </Button>
      ) : null}
    </footer>
  );
}
